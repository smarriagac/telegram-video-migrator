"""get_channel_messages(limit=N) must return N real messages whenever more exist.

The gallery shows "Cargar más" only when a page comes back full. Service messages (joins, pins...) are
dropped from the page, so asking Telegram for exactly N raw messages returned fewer than N and hid the
button although the channel had thousands more.
"""
from __future__ import annotations

from datetime import datetime
from types import SimpleNamespace

from backend.infrastructure.telegram.telethon_adapter import TelethonAdapter


def real(msg_id: int):
    return SimpleNamespace(
        id=msg_id, message=f"texto {msg_id}", date=datetime(2026, 1, 1, 10, 0),
        photo=None, document=None, media=None, views=1, action=None,
    )


def service(msg_id: int):
    return SimpleNamespace(
        id=msg_id, message="", date=datetime(2026, 1, 1, 10, 0),
        photo=None, document=None, media=None, views=None, action=object(),
    )


class FakeClient:
    """iter_messages honours `limit` and `offset_id` like Telethon (newest first)."""

    def __init__(self, messages):
        self.messages = sorted(messages, key=lambda m: -m.id)
        self.calls: list[dict] = []
        self.yielded = 0

    async def iter_messages(self, channel_id, limit=None, offset_id=None):
        self.calls.append({"limit": limit, "offset_id": offset_id})
        pool = [m for m in self.messages if not offset_id or m.id < offset_id]
        for m in (pool[:limit] if limit else pool):
            self.yielded += 1
            yield m


def make_adapter(client: FakeClient) -> TelethonAdapter:
    adapter = TelethonAdapter(client=client)  # type: ignore[arg-type]

    async def _noop(c=None):
        return None

    adapter._ensure_connected = _noop  # type: ignore[method-assign]
    return adapter


def history(total: int, service_ids: set[int]):
    return [service(i) if i in service_ids else real(i) for i in range(1, total + 1)]


async def test_a_full_page_is_returned_even_if_service_messages_are_interleaved():
    client = FakeClient(history(500, {500, 497, 450}))  # 3 service messages among the newest 100
    page = await make_adapter(client).get_channel_messages(1, limit=100)
    assert len(page) == 100
    assert all(m.text.startswith("texto") for m in page)


async def test_the_next_page_continues_from_the_oldest_returned_id_without_gaps_or_repeats():
    client = FakeClient(history(500, {500, 497, 450}))
    adapter = make_adapter(client)
    first = await adapter.get_channel_messages(1, limit=100)
    second = await adapter.get_channel_messages(1, limit=100, offset_id=min(m.id for m in first))
    ids = [m.id for m in first + second]
    assert len(ids) == len(set(ids)) == 200
    assert ids == sorted(ids, reverse=True)


async def test_the_last_page_is_short_when_the_channel_runs_out():
    client = FakeClient(history(40, {40, 39}))
    page = await make_adapter(client).get_channel_messages(1, limit=100)
    assert len(page) == 38


async def test_a_channel_made_only_of_service_messages_does_not_scan_forever():
    client = FakeClient([service(i) for i in range(1, 10_001)])
    page = await make_adapter(client).get_channel_messages(1, limit=100)
    assert page == []
    assert client.yielded <= 1000


async def test_offset_id_is_forwarded_to_telegram():
    client = FakeClient(history(300, set()))
    await make_adapter(client).get_channel_messages(1, limit=50, offset_id=120)
    assert client.calls[0]["offset_id"] == 120


async def test_small_pages_are_unaffected():
    client = FakeClient(history(300, set()))
    page = await make_adapter(client).get_channel_messages(1, limit=5)
    assert [m.id for m in page] == [300, 299, 298, 297, 296]
