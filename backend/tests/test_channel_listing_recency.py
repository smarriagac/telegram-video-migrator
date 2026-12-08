"""The channel/group selector must keep the MOST RECENT chats when it truncates, not the first alphabetically."""
from __future__ import annotations

from types import SimpleNamespace

import httpx

from backend.infrastructure.telegram.telethon_adapter import TelethonAdapter
from backend.main import app
from backend.presentation.dependencies import get_telegram_gateway


def dialog(idx: int, title: str, *, creator: bool = False, megagroup: bool = False, admin: bool = False):
    """A Telethon-like dialog. Dialog lists arrive newest first."""
    entity = SimpleNamespace(
        username=None,
        creator=creator,
        broadcast=not megagroup,
        megagroup=megagroup,
        admin_rights=SimpleNamespace(post_messages=True) if admin else None,
    )
    return SimpleNamespace(
        id=-1000000000000 - idx,
        name=title,
        is_channel=True,
        is_group=megagroup,
        entity=entity,
    )


class FakeClient:
    def __init__(self, dialogs):
        self._dialogs = dialogs
        self.asked_limit = None

    async def get_dialogs(self, limit=None):
        self.asked_limit = limit
        return self._dialogs[:limit] if limit else self._dialogs


def make_adapter() -> TelethonAdapter:
    adapter = TelethonAdapter(client=None)  # type: ignore[arg-type]

    async def _noop(client=None):
        return None

    adapter._ensure_connected = _noop  # type: ignore[method-assign]
    return adapter


async def fetch(dialogs, limit):
    adapter = make_adapter()
    client = FakeClient(dialogs)
    result = await adapter._fetch_channels_for_client(client, limit, 1, "Cuenta Principal")
    return result, client


def history_with_new_groups():
    """5 newest groups where the user is NOT admin (can_post False), then 150 older channels they own."""
    newest = [dialog(i, f"Zeta nuevo {i}", megagroup=True) for i in range(5)]
    older = [dialog(100 + i, f"Canal {i:03d}", creator=True) for i in range(150)]
    return newest + older


async def test_the_most_recent_groups_survive_truncation_even_if_they_sort_last():
    result, _ = await fetch(history_with_new_groups(), limit=100)
    titles = {c.title for c in result}
    assert {f"Zeta nuevo {i}" for i in range(5)} <= titles
    assert len(result) == 100


async def test_truncation_drops_the_oldest_chats():
    result, _ = await fetch(history_with_new_groups(), limit=100)
    titles = {c.title for c in result}
    # 5 newest + 95 most recent of the older ones; the 55 oldest are the ones left out
    assert "Canal 094" in titles
    assert "Canal 095" not in titles


async def test_the_result_keeps_its_display_order_postable_first_then_alphabetical():
    result, _ = await fetch(history_with_new_groups(), limit=100)
    keys = [(not c.can_post, c.title.lower()) for c in result]
    assert keys == sorted(keys)
    assert result[0].can_post is True and result[-1].title.startswith("Zeta nuevo")


async def test_nothing_is_dropped_when_the_account_has_fewer_chats_than_the_limit():
    result, _ = await fetch(history_with_new_groups()[:40], limit=100)
    assert len(result) == 40


async def test_private_chats_are_ignored_and_do_not_count_against_the_limit():
    private = SimpleNamespace(id=7, name="Ana", is_channel=False, is_group=False, entity=SimpleNamespace())
    result, _ = await fetch([private] * 30 + history_with_new_groups(), limit=100)
    assert all(c.title != "Ana" for c in result)
    assert len(result) == 100


async def test_it_scans_at_least_twice_the_limit_of_dialogs():
    _, client = await fetch(history_with_new_groups(), limit=300)
    assert client.asked_limit == 600


async def test_the_endpoint_asks_for_enough_channels_by_default():
    asked = {}

    class Gateway:
        async def get_managed_channels(self, limit=100, account_id=None):
            asked["limit"] = limit
            return []

    app.dependency_overrides[get_telegram_gateway] = lambda: Gateway()
    try:
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as c:
            res = await c.get("/api/channels")
    finally:
        app.dependency_overrides.pop(get_telegram_gateway, None)
    assert res.status_code == 200
    assert asked["limit"] == 500
