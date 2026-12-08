from __future__ import annotations

import asyncio
import logging
import re
from pathlib import Path
from typing import Any
from telethon import TelegramClient, types
from telethon.errors import (
    FloodWaitError,
    ChatAdminRequiredError,
    ChannelPrivateError,
    UserBannedInChannelError,
)

from backend.domain.entities.channel import Channel
from backend.domain.entities.video_message import VideoMessage
from backend.domain.entities.dialog import TelegramDialog
from backend.domain.entities.chat_message import ChatMessage
from backend.domain.entities.channel_message import ChannelMessage
from backend.domain.exceptions.domain_exceptions import (
    ChannelAccessDeniedException,
    FloodWaitDomainException,
)
from backend.domain.ports.telegram_gateway_port import TelegramGatewayPort

logger = logging.getLogger(__name__)


class TelethonAdapter(TelegramGatewayPort):
    """Telethon implementation of TelegramGatewayPort using MTProto."""

    def __init__(self, client: TelegramClient, pool: Any = None, tenant_id: str | None = None) -> None:
        self.client = client
        self.pool = pool
        self.tenant_id = str(tenant_id) if tenant_id is not None else None
        self._avatar_cache: dict[int, bytes | None] = {}

    def _get_client(self, account_id: int | None = None) -> TelegramClient:
        if self.pool and account_id is not None:
            c = self.pool.get_client(account_id, tenant_id=self.tenant_id)
            if c:
                return c
            if self.tenant_id is not None:
                raise ChannelAccessDeniedException(
                    f"Account #{account_id} does not belong to tenant '{self.tenant_id}' or is not active."
                )
        if self.pool and self.tenant_id:
            tenant_client = self.pool.get_client(tenant_id=self.tenant_id)
            if tenant_client:
                return tenant_client
        return self.client

    async def _ensure_connected(self, client: TelegramClient | None = None) -> None:
        target = client or self.client
        is_conn = target.is_connected()
        if asyncio.iscoroutine(is_conn):
            is_conn = await is_conn
        if not is_conn:
            await target.connect()
        auth = target.is_user_authorized()
        if asyncio.iscoroutine(auth):
            auth = await auth
        if not auth:
            raise ChannelAccessDeniedException(
                "La cuenta de Telegram no está autorizada. Por favor vinculá una sesión válida en Configuración o con el script."
            )

    async def _fetch_channels_for_client(
        self, client: TelegramClient, limit: int, account_id: int, account_name: str | None
    ) -> list[Channel]:
        channels: list[Channel] = []
        try:
            await self._ensure_connected(client)
            scan_limit = max(limit * 2, 250)
            dialogs = await client.get_dialogs(limit=scan_limit)
            for dialog in dialogs:
                if not dialog.is_channel and not dialog.is_group:
                    continue

                entity = dialog.entity
                is_broadcast = getattr(entity, "broadcast", False)
                is_megagroup = getattr(entity, "megagroup", False)
                is_creator = getattr(entity, "creator", False)
                admin_rights = getattr(entity, "admin_rights", None)

                can_post = False
                if is_creator:
                    can_post = True
                elif is_broadcast and admin_rights and getattr(admin_rights, "post_messages", False):
                    can_post = True
                elif (is_megagroup or dialog.is_group) and admin_rights:
                    can_post = True

                chat_type = "supergroup" if is_megagroup else ("channel" if is_broadcast else "group")

                channels.append(
                    Channel(
                        id=dialog.id,
                        title=dialog.name or "Untitled Channel",
                        username=getattr(entity, "username", None),
                        can_post=can_post,
                        account_id=account_id,
                        account_name=account_name,
                        type=chat_type,
                    )
                )

            # `get_dialogs` yields the most recent chats first: truncate BEFORE sorting so the cut drops
            # the oldest chats. Truncating the alphabetically sorted list dropped recently added groups.
            channels = channels[:limit]
            channels.sort(key=lambda c: (not c.can_post, c.title.lower()))
            return channels
        except FloodWaitError as e:
            raise FloodWaitDomainException(seconds=e.seconds) from e
        except Exception as e:
            logger.error(f"Error fetching managed channels for account #{account_id}: {e}")
            raise

    async def get_managed_channels(self, limit: int = 100, account_id: int | None = None) -> list[Channel]:
        """Retrieve channels where the authenticated user has posting rights."""
        if self.pool and account_id is None:
            all_channels: list[Channel] = []
            seen_keys = set()
            clients_to_query = (
                self.pool.list_clients(tenant_id=self.tenant_id)
                if self.tenant_id
                else self.pool.list_clients()
            )
            for acc_id, acc_name, cl in clients_to_query:
                try:
                    channels = await self._fetch_channels_for_client(cl, limit, acc_id, acc_name)
                    for ch in channels:
                        key = (ch.id, ch.account_id)
                        if key not in seen_keys:
                            seen_keys.add(key)
                            all_channels.append(ch)
                except Exception as ex:
                    logger.warning(f"Error fetching channels for account {acc_name} (#{acc_id}): {ex}")
            all_channels.sort(key=lambda c: (not c.can_post, c.title.lower()))
            return all_channels

        target_client = self._get_client(account_id)
        acc_name = self.pool.get_account_name(account_id) if self.pool and account_id else "Cuenta Principal"
        effective_acc_id = account_id or 1
        return await self._fetch_channels_for_client(target_client, limit, effective_acc_id, acc_name)

    async def get_channel_messages(
        self, channel_id: int, limit: int = 50, offset_id: int | None = None, account_id: int | None = None
    ) -> list[ChannelMessage]:
        """Fetch preview messages from a channel for user selection."""
        results: list[ChannelMessage] = []
        try:
            client = self._get_client(account_id)
            await self._ensure_connected(client)
            # Service messages (joins, pins, ...) are dropped below, so asking Telegram for exactly `limit`
            # raw messages returned short pages. The gallery only offers "load more" after a FULL page, so a
            # short page hid the button on channels with thousands of messages. Scan beyond `limit`, stop as
            # soon as `limit` real messages are collected, and cap the scan for channels that are mostly
            # service messages.
            max_scan = max(limit * 5, limit + 200)
            iter_kwargs: dict[str, Any] = {"limit": max_scan}
            if offset_id:
                iter_kwargs["offset_id"] = offset_id

            async for message in client.iter_messages(channel_id, **iter_kwargs):
                if len(results) >= limit:
                    break
                if isinstance(message, types.MessageService) or getattr(message, "action", None) is not None:
                    continue

                media_type: str | None = None
                file_size: int | None = None

                photo = getattr(message, "photo", None)
                if not photo and hasattr(message, "media") and hasattr(message.media, "photo"):
                    photo = message.media.photo

                doc = getattr(message, "document", None)
                if not doc and hasattr(message, "media") and hasattr(message.media, "document"):
                    doc = message.media.document

                if photo and isinstance(photo, types.Photo):
                    media_type = "photo"
                elif doc and isinstance(doc, types.Document):
                    is_video = getattr(doc, "mime_type", "").startswith("video/") or any(
                        isinstance(attr, types.DocumentAttributeVideo)
                        for attr in getattr(doc, "attributes", [])
                    )
                    media_type = "video" if is_video else "document"
                    file_size = getattr(doc, "size", None)
                elif message.message:
                    media_type = "text"

                date_str = message.date.strftime("%Y-%m-%d %H:%M") if message.date else ""
                views = getattr(message, "views", None)

                results.append(
                    ChannelMessage(
                        id=message.id,
                        channel_id=channel_id,
                        text=message.message or "",
                        media_type=media_type,
                        date=date_str,
                        file_size=file_size,
                        views=views,
                    )
                )
            return results
        except FloodWaitError as e:
            raise FloodWaitDomainException(seconds=e.seconds) from e
        except (ChatAdminRequiredError, ChannelPrivateError, UserBannedInChannelError) as e:
            raise ChannelAccessDeniedException(str(e)) from e
        except Exception as e:
            logger.error(f"Error fetching channel messages for {channel_id}: {e}")
            raise

    async def get_message_thumbnail(
        self, channel_id: int, message_id: int, repo: Any = None, account_id: int | None = None
    ) -> bytes | None:
        """Fetch small image thumbnail for a message with disk caching and provenance fallback."""
        cache_dir = Path("/app/data/thumbnails")
        cache_file = cache_dir / f"{channel_id}_{message_id}.jpg"

        try:
            cache_dir.mkdir(parents=True, exist_ok=True)
            if cache_file.exists():
                return cache_file.read_bytes()
        except Exception:
            pass

        try:
            client = self._get_client(account_id)
            await self._ensure_connected(client)
            try:
                entity = await client.get_input_entity(channel_id)
            except Exception:
                entity = await client.get_entity(channel_id)
            msg = await client.get_messages(entity, ids=message_id)
            if msg and msg.media:
                # Download thumbnail directly to memory buffer
                thumb_data = await client.download_media(msg, file=bytes, thumb=-1)
                if not thumb_data:
                    thumb_data = await client.download_media(msg, file=bytes, thumb=0)
                if not thumb_data and getattr(msg, "photo", None):
                    thumb_data = await client.download_media(msg, file=bytes)

                if thumb_data and isinstance(thumb_data, bytes):
                    try:
                        cache_file.write_bytes(thumb_data)
                    except Exception:
                        pass
                    return thumb_data

            # Fallback for cloned/migrated messages without embedded thumbnail in target:
            # Query source channel & message provenance from DB
            if repo is not None and hasattr(repo, "get_source_item_for_target"):
                source_info = await repo.get_source_item_for_target(channel_id, message_id)
                if source_info:
                    src_chan_id, src_msg_id = source_info
                    src_cache_file = cache_dir / f"{src_chan_id}_{src_msg_id}.jpg"
                    if src_cache_file.exists():
                        try:
                            data = src_cache_file.read_bytes()
                            if data:
                                cache_file.write_bytes(data)
                                return data
                        except Exception:
                            pass

                    try:
                        try:
                            src_entity = await client.get_input_entity(src_chan_id)
                        except Exception:
                            src_entity = await client.get_entity(src_chan_id)
                        src_msg = await client.get_messages(src_entity, ids=src_msg_id)
                        if src_msg and src_msg.media:
                            src_thumb = await client.download_media(src_msg, file=bytes, thumb=-1)
                            if not src_thumb:
                                src_thumb = await client.download_media(src_msg, file=bytes, thumb=0)
                            if not src_thumb and getattr(src_msg, "photo", None):
                                src_thumb = await client.download_media(src_msg, file=bytes)
                            if src_thumb and isinstance(src_thumb, bytes):
                                try:
                                    cache_file.write_bytes(src_thumb)
                                    src_cache_file.write_bytes(src_thumb)
                                except Exception:
                                    pass
                                return src_thumb
                    except Exception as src_err:
                        logger.debug(f"Could not load thumbnail from source message #{src_msg_id} in {src_chan_id}: {src_err}")

            return None
        except Exception as e:
            logger.warning(f"Could not load thumbnail for msg #{message_id} in channel {channel_id}: {e}")
            return None

    async def get_message_media_for_streaming(
        self, channel_id: int, message_id: int, repo: Any = None, account_id: int | None = None
    ) -> tuple[TelegramClient, Any, int, str] | None:
        """Fetch client, media object, file size and mime_type for video streaming with provenance fallback."""
        try:
            client = self._get_client(account_id)
            await self._ensure_connected(client)
            try:
                entity = await client.get_input_entity(channel_id)
            except Exception:
                entity = await client.get_entity(channel_id)

            msg = await client.get_messages(entity, ids=message_id)
            media = None
            if msg and msg.media:
                media = getattr(msg, "video", None) or getattr(msg, "document", None) or msg.media

            if not media and repo is not None and hasattr(repo, "get_source_item_for_target"):
                source_info = await repo.get_source_item_for_target(channel_id, message_id)
                if source_info:
                    src_chan_id, src_msg_id = source_info
                    try:
                        src_entity = await client.get_input_entity(src_chan_id)
                    except Exception:
                        src_entity = await client.get_entity(src_chan_id)
                    src_msg = await client.get_messages(src_entity, ids=src_msg_id)
                    if src_msg and src_msg.media:
                        media = getattr(src_msg, "video", None) or getattr(src_msg, "document", None) or src_msg.media

            if not media:
                return None

            file_size = getattr(media, "size", 0)
            mime_type = getattr(media, "mime_type", "video/mp4") or "video/mp4"
            return client, media, file_size, mime_type
        except Exception as e:
            logger.warning(f"Error fetching media for streaming in chat {channel_id} msg {message_id}: {e}")
            return None

    @staticmethod
    async def stream_media_range(
        client: TelegramClient, media: Any, start: int, length: int, chunk_size: int = 256 * 1024
    ):
        """Asynchronously stream chunks of bytes for a media object starting at offset."""
        bytes_sent = 0
        async for chunk in client.iter_download(media, offset=start, request_size=chunk_size):
            remaining = length - bytes_sent
            if remaining <= 0:
                break
            if len(chunk) > remaining:
                yield chunk[:remaining]
                bytes_sent += remaining
                break
            yield chunk
            bytes_sent += len(chunk)

    async def fetch_channel_videos(
        self, channel_id: int, after_message_id: int | None = None, account_id: int | None = None
    ) -> list[VideoMessage]:
        """Fetch all messages (videos, photos, documents, text) sequentially from channel."""
        messages_to_migrate: list[VideoMessage] = []
        min_id = after_message_id or 0
        try:
            client = self._get_client(account_id)
            await self._ensure_connected(client)
            async for message in client.iter_messages(channel_id, min_id=min_id, reverse=True):
                # Ignore service messages (e.g. pinned message, member join/leave, avatar changes)
                if isinstance(message, types.MessageService) or getattr(message, "action", None) is not None:
                    continue

                # Serialize formatting entities if present
                entities_data: list[dict[str, Any]] = []
                if message.entities:
                    for ent in message.entities:
                        try:
                            entities_data.append(ent.to_dict())
                        except Exception:
                            pass

                caption_text = message.message or ""

                # Check for Photo
                photo = getattr(message, "photo", None)
                if not photo and hasattr(message, "media") and hasattr(message.media, "photo"):
                    photo = message.media.photo

                # Check for Document / Video
                doc = getattr(message, "document", None)
                if not doc and hasattr(message, "media") and hasattr(message.media, "document"):
                    doc = message.media.document

                if photo and isinstance(photo, types.Photo):
                    p_w = 0
                    p_h = 0
                    p_size = 0
                    if getattr(photo, "sizes", None):
                        largest = photo.sizes[-1]
                        p_w = getattr(largest, "w", 0) or 0
                        p_h = getattr(largest, "h", 0) or 0
                        p_size = getattr(largest, "size", 0) or 0
                    messages_to_migrate.append(
                        VideoMessage(
                            message_id=message.id,
                            input_document_id=photo.id,
                            access_hash=photo.access_hash,
                            file_reference=photo.file_reference,
                            caption=caption_text,
                            entities=entities_data,
                            source_channel_id=channel_id,
                            media_type="photo",
                            width=int(p_w),
                            height=int(p_h),
                            file_size=int(p_size),
                        )
                    )
                elif doc and isinstance(doc, types.Document):
                    is_video = False
                    if getattr(doc, "mime_type", "").startswith("video/"):
                        is_video = True
                    elif any(isinstance(attr, types.DocumentAttributeVideo) for attr in getattr(doc, "attributes", [])):
                        is_video = True

                    duration = 0
                    width = 0
                    height = 0
                    for attr in getattr(doc, "attributes", []):
                        if isinstance(attr, types.DocumentAttributeVideo):
                            duration = getattr(attr, "duration", 0) or 0
                            width = getattr(attr, "w", 0) or 0
                            height = getattr(attr, "h", 0) or 0
                            break
                    file_size = getattr(doc, "size", 0) or 0

                    media_type = "video" if is_video else "document"
                    messages_to_migrate.append(
                        VideoMessage(
                            message_id=message.id,
                            input_document_id=doc.id,
                            access_hash=doc.access_hash,
                            file_reference=doc.file_reference,
                            caption=caption_text,
                            entities=entities_data,
                            source_channel_id=channel_id,
                            media_type=media_type,
                            duration=int(duration),
                            width=int(width),
                            height=int(height),
                            file_size=int(file_size),
                        )
                    )
                elif caption_text.strip():
                    messages_to_migrate.append(
                        VideoMessage(
                            message_id=message.id,
                            input_document_id=0,
                            access_hash=0,
                            file_reference=b"",
                            caption=caption_text,
                            entities=entities_data,
                            source_channel_id=channel_id,
                            media_type="text",
                        )
                    )
                elif message.media:
                    messages_to_migrate.append(
                        VideoMessage(
                            message_id=message.id,
                            input_document_id=0,
                            access_hash=0,
                            file_reference=b"",
                            caption=caption_text,
                            entities=entities_data,
                            source_channel_id=channel_id,
                            media_type="document",
                        )
                    )

            return messages_to_migrate
        except FloodWaitError as e:
            raise FloodWaitDomainException(seconds=e.seconds) from e
        except (ChatAdminRequiredError, ChannelPrivateError, UserBannedInChannelError) as e:
            raise ChannelAccessDeniedException(str(e)) from e

    async def copy_video_by_reference(
        self, target_channel_id: int, video: VideoMessage, account_id: int | None = None
    ) -> int:
        """Post existing message (video, photo, document, text) to target channel.
        
        Zero file bytes are uploaded or downloaded when MTProto reference is accepted;
        Telegram links the existing document/photo.
        Does NOT set forward headers, generating a fresh clean message with original caption.
        If source channel has protected content (noforwards enabled), gracefully falls back
        to resilient temporary download and upload.
        """
        raw_entities = None
        if getattr(video, "entities", None):
            raw_entities = []
            for ent_dict in video.entities:
                try:
                    raw_entities.append(types.TypeMessageEntity.from_dict(ent_dict))
                except Exception:
                    pass

        client = self._get_client(account_id)
        await self._ensure_connected(client)

        # 1. Plain text messages
        if video.media_type == "text":
            try:
                sent_msg = await client.send_message(
                    target_channel_id,
                    message=video.caption or "",
                    formatting_entities=raw_entities,
                )
                return sent_msg.id
            except FloodWaitError as e:
                raise FloodWaitDomainException(seconds=e.seconds) from e
            except (ChatAdminRequiredError, ChannelPrivateError, UserBannedInChannelError) as e:
                raise ChannelAccessDeniedException(str(e)) from e
            except Exception as e:
                logger.error(f"Error sending text message #{video.message_id}: {e}")
                raise

        # 2. Media messages (photo, video, document)
        if video.media_type == "photo" and video.input_document_id:
            media_handle = types.InputPhoto(
                id=video.input_document_id,
                access_hash=video.access_hash,
                file_reference=video.file_reference,
            )
        elif video.input_document_id:
            media_handle = types.InputDocument(
                id=video.input_document_id,
                access_hash=video.access_hash,
                file_reference=video.file_reference,
            )
        else:
            media_handle = None

        try:
            if media_handle is not None:
                sent_msg = await client.send_file(
                    target_channel_id,
                    file=media_handle,
                    caption=video.caption or "",
                    formatting_entities=raw_entities,
                )
                return sent_msg.id
            else:
                raise Exception("protected chat fallback needed: no media handle")
        except Exception as e:
            if isinstance(e, FloodWaitError):
                raise FloodWaitDomainException(seconds=e.seconds) from e
            if isinstance(e, (ChatAdminRequiredError, ChannelPrivateError, UserBannedInChannelError)):
                raise ChannelAccessDeniedException(str(e)) from e

            logger.info(
                f"Reference copy failed for message #{video.message_id} ({video.media_type}): {e}. Attempting resilient download/upload fallback..."
            )
            if video.source_channel_id:
                import tempfile
                import os

                source_msg = await client.get_messages(video.source_channel_id, ids=video.message_id)
                if source_msg and source_msg.media:
                    suffix = ".mp4" if video.media_type == "video" else (".jpg" if video.media_type == "photo" else "")
                    with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as tmp:
                        tmp_path = tmp.name
                    try:
                        downloaded = await client.download_media(source_msg, file=tmp_path)
                        if downloaded and os.path.exists(downloaded):
                            sent_msg = await client.send_file(
                                target_channel_id,
                                file=downloaded,
                                caption=video.caption or "",
                                formatting_entities=raw_entities,
                            )
                            return sent_msg.id
                    finally:
                        if os.path.exists(tmp_path):
                            try:
                                os.remove(tmp_path)
                            except Exception:
                                pass
            raise

    async def copy_media_cross_account(
        self,
        source_channel_id: int,
        target_channel_id: int,
        video: VideoMessage,
        source_account_id: int,
        target_account_id: int,
    ) -> int:
        """Bridge copy media between different accounts using temporary streaming buffer."""
        src_client = self._get_client(source_account_id)
        tgt_client = self._get_client(target_account_id)
        await self._ensure_connected(src_client)
        await self._ensure_connected(tgt_client)

        raw_entities = None
        if getattr(video, "entities", None):
            raw_entities = []
            for ent_dict in video.entities:
                try:
                    if isinstance(ent_dict, dict):
                        raw_entities.append(types.TypeMessageEntity.from_dict(ent_dict))
                    else:
                        raw_entities.append(ent_dict)
                except Exception:
                    pass

        caption = video.caption or ""

        # 1. Plain text messages
        if video.media_type == "text" or (not video.input_document_id and video.media_type != "photo"):
            try:
                sent_msg = await tgt_client.send_message(
                    target_channel_id,
                    message=caption,
                    formatting_entities=raw_entities,
                )
                return sent_msg.id
            except FloodWaitError as e:
                raise FloodWaitDomainException(seconds=e.seconds) from e
            except (ChatAdminRequiredError, ChannelPrivateError, UserBannedInChannelError) as e:
                raise ChannelAccessDeniedException(str(e)) from e

        # 2. Media messages (video, photo, document)
        import tempfile
        import os

        suffix = ".mp4" if video.media_type == "video" else (".jpg" if video.media_type == "photo" else "")
        with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as tmp:
            tmp_path = tmp.name

        try:
            src_msg = await src_client.get_messages(source_channel_id, ids=video.message_id)
            if not src_msg or not src_msg.media:
                sent_msg = await tgt_client.send_message(
                    target_channel_id,
                    message=caption,
                    formatting_entities=raw_entities,
                )
                return sent_msg.id

            downloaded = await src_client.download_media(src_msg, file=tmp_path)
            if not downloaded or not os.path.exists(downloaded):
                raise RuntimeError(f"Failed to download media for message #{video.message_id}")

            sent_msg = await tgt_client.send_file(
                target_channel_id,
                file=downloaded,
                caption=caption,
                formatting_entities=raw_entities,
            )
            return sent_msg.id
        except FloodWaitError as e:
            raise FloodWaitDomainException(seconds=e.seconds) from e
        except (ChatAdminRequiredError, ChannelPrivateError, UserBannedInChannelError) as e:
            raise ChannelAccessDeniedException(str(e)) from e
        finally:
            if os.path.exists(tmp_path):
                try:
                    os.remove(tmp_path)
                except Exception:
                    pass

    @staticmethod
    def _extract_rich_text(rt: Any) -> str:
        """Recursively extract plain text from RichText TL objects (TextPlain, TextConcat, TextBold, etc.)."""
        if not rt:
            return ""
        if hasattr(rt, "text"):
            return TelethonAdapter._extract_rich_text(rt.text)
        if hasattr(rt, "texts"):
            return "".join(TelethonAdapter._extract_rich_text(t) for t in rt.texts)
        if isinstance(rt, str):
            return rt
        return str(rt)

    @classmethod
    def _extract_message_text(cls, msg: Any) -> str:
        """Extract user-visible text from a message, including rich_message blocks and service actions."""
        if not msg:
            return ""

        # 1. Standard text message or caption
        if getattr(msg, "message", None):
            return msg.message

        # 2. Rich message (Telegram Business / E-commerce receipt or rich page)
        rich = getattr(msg, "rich_message", None)
        if rich and hasattr(rich, "blocks"):
            lines: list[str] = []
            for b in rich.blocks:
                b_text = getattr(b, "text", None)
                b_rows = getattr(b, "rows", None)
                b_items = getattr(b, "items", None)
                if b_text:
                    lines.append(cls._extract_rich_text(b_text))
                elif b_rows:
                    table_lines: list[str] = []
                    for r in b_rows:
                        cells = [
                            cls._extract_rich_text(getattr(c, "text", ""))
                            for c in getattr(r, "cells", [])
                        ]
                        if len(cells) == 2:
                            table_lines.append(f"• **{cells[0]}**: {cells[1]}")
                        elif cells:
                            table_lines.append(" | ".join(cells))
                    if table_lines:
                        lines.append("\n".join(table_lines))
                elif b_items:
                    for it in b_items:
                        lines.append(f"• {cls._extract_rich_text(it)}")
            result = "\n\n".join(l for l in lines if l.strip())
            if result:
                return result

        # 3. Service messages (MessageService actions)
        action = getattr(msg, "action", None)
        if action:
            action_type = type(action).__name__
            if action_type == "MessageActionChatJoinedByLink":
                return "Se unió mediante enlace de invitación"
            if action_type == "MessageActionPinMessage":
                return "Fijó un mensaje"
            if action_type == "MessageActionChatEditPhoto":
                return "Actualizó la foto del grupo"
            if hasattr(action, "title"):
                return f"Cambió el título a: {action.title}"
            return f"[{action_type}]"

        # 4. Special media descriptions
        media = getattr(msg, "media", None)
        if media:
            media_type_name = type(media).__name__
            if media_type_name == "MessageMediaPoll":
                q = getattr(media.poll, "question", "")
                q_text = getattr(q, "text", q) if hasattr(q, "text") else str(q)
                return f"📊 Encuesta: {q_text}"
            if media_type_name == "MessageMediaContact":
                first = getattr(media, "first_name", "")
                phone = getattr(media, "phone_number", "")
                return f"👤 Contacto: {first} ({phone})".strip()
            if media_type_name == "MessageMediaGeo":
                return "📍 Ubicación compartida"
            if media_type_name == "MessageMediaDice":
                emo = getattr(media, "emoticon", "Dado")
                return f"🎲 {emo}"
            if getattr(msg, "video", None):
                return "[Video]"
            if getattr(msg, "photo", None):
                return "[Foto]"
            if getattr(msg, "document", None):
                return "[Documento]"

        return ""

    async def get_dialogs(self, limit: int = 50, account_id: int | None = None) -> list[TelegramDialog]:
        """Retrieve conversation dialogs (users, groups, channels) for authenticated account."""
        dialogs_list: list[TelegramDialog] = []
        try:
            client = self._get_client(account_id)
            await self._ensure_connected(client)
            dialogs = await client.get_dialogs(limit=limit)
            for dialog in dialogs:
                if dialog.is_user:
                    chat_type = "user"
                elif dialog.is_group:
                    chat_type = "group"
                elif dialog.is_channel:
                    chat_type = "channel"
                else:
                    chat_type = "user"

                can_post = True
                if dialog.is_channel:
                    entity = dialog.entity
                    is_broadcast = getattr(entity, "broadcast", False)
                    is_creator = getattr(entity, "creator", False)
                    admin_rights = getattr(entity, "admin_rights", None)
                    default_banned = getattr(entity, "default_banned_rights", None)

                    if is_broadcast:
                        can_post = bool(is_creator or (admin_rights and getattr(admin_rights, "post_messages", False)))
                    else:
                        if not is_creator and not admin_rights:
                            if default_banned and getattr(default_banned, "send_messages", False):
                                can_post = False
                elif dialog.is_group:
                    entity = dialog.entity
                    default_banned = getattr(entity, "default_banned_rights", None)
                    if default_banned and getattr(default_banned, "send_messages", False):
                        can_post = False

                last_msg_text = None
                last_msg_date = None
                if dialog.message:
                    last_msg_text = self._extract_message_text(dialog.message)
                    if not last_msg_text:
                        last_msg_text = (
                            "[Video]" if getattr(dialog.message, "video", None) else "[Archivo/Foto]"
                        )
                    if dialog.message.date:
                        last_msg_date = dialog.message.date.strftime("%H:%M")

                colors = ["bg-cyan-500", "bg-emerald-500", "bg-purple-500", "bg-blue-500", "bg-amber-500"]
                avatar_color = colors[abs(dialog.id) % len(colors)]

                raw_d = getattr(dialog, "dialog", None)
                read_inbox_max_id = getattr(raw_d, "read_inbox_max_id", 0) or 0
                read_outbox_max_id = getattr(raw_d, "read_outbox_max_id", 0) or 0

                is_creator = bool(getattr(dialog.entity, "creator", False))
                admin_rights = getattr(dialog.entity, "admin_rights", None)
                is_admin = bool(admin_rights) or is_creator
                participants_count = getattr(dialog.entity, "participants_count", None)
                online_count = None
                is_online = None
                status_text = None

                if chat_type == "channel":
                    if participants_count is not None:
                        status_text = f"{participants_count:,} suscriptores".replace(",", ".")
                    else:
                        status_text = "Canal"
                elif chat_type == "group":
                    if participants_count is not None:
                        status_text = f"{participants_count:,} miembros".replace(",", ".")
                    else:
                        status_text = "Grupo"
                elif chat_type == "user":
                    status_obj = getattr(dialog.entity, "status", None)
                    status_name = type(status_obj).__name__
                    if status_name == "UserStatusOnline":
                        is_online = True
                        status_text = "En línea"
                    elif status_name == "UserStatusRecently":
                        is_online = False
                        status_text = "Visto recientemente"
                    elif status_name == "UserStatusOffline":
                        is_online = False
                        status_text = "Desconectado"
                    elif getattr(dialog.entity, "bot", False):
                        status_text = "Bot"
                    else:
                        status_text = "Usuario"

                dialogs_list.append(
                    TelegramDialog(
                        id=dialog.id,
                        title=dialog.name or "Sin título",
                        type=chat_type,
                        unread_count=dialog.unread_count or 0,
                        last_message=last_msg_text,
                        last_message_date=last_msg_date,
                        avatar_color=avatar_color,
                        can_post=can_post,
                        read_inbox_max_id=read_inbox_max_id,
                        read_outbox_max_id=read_outbox_max_id,
                        username=getattr(dialog.entity, "username", None),
                        account_id=account_id,
                        participants_count=participants_count,
                        online_count=online_count,
                        is_creator=is_creator,
                        is_admin=is_admin,
                        is_online=is_online,
                        status_text=status_text,
                    )
                )
            return dialogs_list
        except FloodWaitError as e:
            raise FloodWaitDomainException(seconds=e.seconds) from e
        except Exception as e:
            logger.error(f"Error fetching dialogs: {e}")
            raise

    async def mark_dialog_as_read(
        self, chat_id: int, max_id: int | None = None, account_id: int | None = None
    ) -> bool:
        """Acknowledge reading messages up to max_id using MTProto send_read_acknowledge."""
        try:
            client = self._get_client(account_id)
            await self._ensure_connected(client)
            try:
                entity = await client.get_input_entity(chat_id)
            except Exception:
                entity = await client.get_entity(chat_id)
            await client.send_read_acknowledge(entity, max_id=max_id)
            return True
        except Exception as e:
            logger.warning(f"Error marking dialog {chat_id} as read: {e}")
            return False

    async def get_chat_messages(
        self,
        chat_id: int,
        limit: int = 50,
        offset_id: int | None = None,
        account_id: int | None = None,
        search_query: str | None = None,
        add_offset: int | None = None,
    ) -> list[ChatMessage]:
        """Fetch message history from a specific chat in chronological order, optionally filtering by search query or paginating by offset_id."""
        messages_list: list[ChatMessage] = []
        try:
            client = self._get_client(account_id)
            await self._ensure_connected(client)

            read_inbox_max_id = 0
            read_outbox_max_id = 0
            try:
                async for d in client.iter_dialogs(limit=50):
                    if d.id == chat_id:
                        raw_d = getattr(d, "dialog", None)
                        read_inbox_max_id = getattr(raw_d, "read_inbox_max_id", 0) or 0
                        read_outbox_max_id = getattr(raw_d, "read_outbox_max_id", 0) or 0
                        break
            except Exception:
                pass

            iter_kwargs: dict[str, Any] = {"limit": limit}
            if offset_id:
                iter_kwargs["offset_id"] = offset_id
            if add_offset is not None:
                iter_kwargs["add_offset"] = add_offset
            if search_query and search_query.strip():
                iter_kwargs["search"] = search_query.strip()

            async for msg in client.iter_messages(chat_id, **iter_kwargs):
                sender_name = "Desconocido"
                if msg.sender:
                    first = getattr(msg.sender, "first_name", "") or ""
                    last = getattr(msg.sender, "last_name", "") or ""
                    title = getattr(msg.sender, "title", "") or ""
                    sender_name = f"{first} {last}".strip() or title or "Usuario"
                elif getattr(msg, "post", False):
                    sender_name = "Canal"

                media_type = None
                if getattr(msg, "video", None):
                    media_type = "video"
                elif getattr(msg, "photo", None):
                    media_type = "photo"
                elif getattr(msg, "document", None):
                    media_type = "document"

                date_str = msg.date.strftime("%H:%M") if msg.date else ""
                is_outgoing = bool(msg.out)
                is_read = (msg.id <= read_outbox_max_id) if is_outgoing else (msg.id <= read_inbox_max_id)

                buttons_matrix: list[list[dict]] | None = None
                if getattr(msg, "reply_markup", None) and hasattr(msg.reply_markup, "rows"):
                    buttons_matrix = []
                    for row_idx, row in enumerate(msg.reply_markup.rows):
                        row_items = []
                        for col_idx, b in enumerate(row.buttons):
                            b_type = getattr(b, "type", None)
                            b_url = getattr(b, "url", None) or (getattr(b_type, "url", None) if b_type else None)
                            b_data = getattr(b, "data", None) or (getattr(b_type, "data", None) if b_type else None)
                            row_items.append({
                                "text": b.text,
                                "url": b_url,
                                "has_callback": bool(b_data),
                                "row": row_idx,
                                "col": col_idx,
                            })
                        if row_items:
                            buttons_matrix.append(row_items)

                text_content = self._extract_message_text(msg)
                if not text_content and media_type:
                    text_content = f"[{media_type.capitalize()}]"

                messages_list.append(
                    ChatMessage(
                        id=msg.id,
                        chat_id=chat_id,
                        sender_id=msg.sender_id or 0,
                        sender_name=sender_name,
                        text=text_content,
                        date=date_str,
                        is_outgoing=is_outgoing,
                        media_type=media_type,
                        is_read=is_read,
                        buttons=buttons_matrix,
                    )
                )
            messages_list.reverse()
            return messages_list
        except FloodWaitError as e:
            raise FloodWaitDomainException(seconds=e.seconds) from e
        except (ChatAdminRequiredError, ChannelPrivateError, UserBannedInChannelError) as e:
            raise ChannelAccessDeniedException(str(e)) from e
        except Exception as e:
            logger.error(f"Error fetching chat messages for chat {chat_id}: {e}")
            raise

    async def pin_chat_message(
        self, chat_id: int, message_id: int, notify: bool = False, account_id: int | None = None
    ) -> bool:
        """Pin a message in a Telegram chat/channel using MTProto."""
        try:
            client = self._get_client(account_id)
            await self._ensure_connected(client)
            await client.pin_message(chat_id, message_id, notify=notify)
            return True
        except FloodWaitError as e:
            raise FloodWaitDomainException(seconds=e.seconds) from e
        except (ChatAdminRequiredError, ChannelPrivateError, UserBannedInChannelError) as e:
            raise ChannelAccessDeniedException(str(e)) from e
        except Exception as e:
            logger.error(f"Error pinning message {message_id} in chat {chat_id}: {e}")
            raise

    async def unpin_chat_message(
        self, chat_id: int, message_id: int | None = None, account_id: int | None = None
    ) -> bool:
        """Unpin a message in a Telegram chat/channel using MTProto."""
        try:
            client = self._get_client(account_id)
            await self._ensure_connected(client)
            await client.unpin_message(chat_id, message_id)
            return True
        except FloodWaitError as e:
            raise FloodWaitDomainException(seconds=e.seconds) from e
        except (ChatAdminRequiredError, ChannelPrivateError, UserBannedInChannelError) as e:
            raise ChannelAccessDeniedException(str(e)) from e
        except Exception as e:
            logger.error(f"Error unpinning message in chat {chat_id}: {e}")
            raise

    async def get_pinned_messages(
        self, chat_id: int, limit: int = 5, account_id: int | None = None
    ) -> list[ChatMessage]:
        """Fetch pinned messages from a chat/channel using InputMessagesFilterPinned."""
        pinned_list: list[ChatMessage] = []
        try:
            client = self._get_client(account_id)
            await self._ensure_connected(client)
            async for msg in client.iter_messages(chat_id, filter=types.InputMessagesFilterPinned(), limit=limit):
                if isinstance(msg, types.MessageService) or getattr(msg, "action", None) is not None:
                    continue

                sender_name = "Desconocido"
                if msg.sender:
                    first = getattr(msg.sender, "first_name", "") or ""
                    last = getattr(msg.sender, "last_name", "") or ""
                    title = getattr(msg.sender, "title", "") or ""
                    sender_name = f"{first} {last}".strip() or title or "Usuario"
                elif getattr(msg, "post", False):
                    sender_name = "Canal"

                media_type = None
                if getattr(msg, "video", None):
                    media_type = "video"
                elif getattr(msg, "photo", None):
                    media_type = "photo"
                elif getattr(msg, "document", None):
                    media_type = "document"

                date_str = msg.date.strftime("%H:%M") if msg.date else ""

                pinned_list.append(
                    ChatMessage(
                        id=msg.id,
                        chat_id=chat_id,
                        sender_id=msg.sender_id or 0,
                        sender_name=sender_name,
                        text=msg.message or "",
                        date=date_str,
                        is_outgoing=bool(msg.out),
                        media_type=media_type,
                        is_read=True,
                        buttons=None,
                    )
                )
            return pinned_list
        except Exception as e:
            logger.warning(f"Error fetching pinned messages for chat {chat_id}: {e}")
            return []

    async def send_local_media(
        self, channel_id: int, file_path: str, caption: str | None = None
    ) -> ChannelMessage:
        """Upload and post a local media file (video/photo/doc) directly to a channel."""
        try:
            await self._ensure_connected()
            entity = await self.client.get_input_entity(channel_id)
            sent = await self.client.send_file(
                entity,
                file_path,
                caption=caption or "",
                supports_streaming=True,
            )

            media_type = "video"
            if getattr(sent, "photo", None):
                media_type = "photo"
            elif getattr(sent, "video", None):
                media_type = "video"
            elif getattr(sent, "document", None):
                media_type = "document"

            file_size = getattr(sent, "file", None).size if getattr(sent, "file", None) else None

            return ChannelMessage(
                id=sent.id,
                channel_id=channel_id,
                text=sent.message or "",
                media_type=media_type,
                date=sent.date.strftime("%Y-%m-%d %H:%M") if sent.date else "",
                file_size=file_size,
            )
        except FloodWaitError as e:
            raise FloodWaitDomainException(seconds=e.seconds) from e
        except (ChatAdminRequiredError, ChannelPrivateError, UserBannedInChannelError) as e:
            raise ChannelAccessDeniedException(str(e)) from e
        except Exception as e:
            logger.error(f"Error uploading local media to channel {channel_id}: {e}")
            raise

    async def send_text_message(
        self, channel_id: int, text: str
    ) -> ChannelMessage:
        """Send a plain text message to a channel."""
        try:
            await self._ensure_connected()
            entity = await self.client.get_input_entity(channel_id)
            sent = await self.client.send_message(entity, text)
            return ChannelMessage(
                id=sent.id,
                channel_id=channel_id,
                text=sent.message or "",
                media_type="text",
                date=sent.date.strftime("%Y-%m-%d %H:%M") if sent.date else "",
            )
        except FloodWaitError as e:
            raise FloodWaitDomainException(seconds=e.seconds) from e
        except (ChatAdminRequiredError, ChannelPrivateError, UserBannedInChannelError) as e:
            raise ChannelAccessDeniedException(str(e)) from e
        except Exception as e:
            logger.error(f"Error sending text message to channel {channel_id}: {e}")
            raise

    async def delete_channel_message(
        self, channel_id: int, message_id: int, account_id: int | None = None
    ) -> bool:
        """Delete a message from a channel."""
        client = self._get_client(account_id)
        try:
            await self._ensure_connected(client)
            entity = await client.get_input_entity(channel_id)
            await client.delete_messages(entity, [message_id])
            return True
        except FloodWaitError as e:
            raise FloodWaitDomainException(seconds=e.seconds) from e
        except (ChatAdminRequiredError, ChannelPrivateError, UserBannedInChannelError) as e:
            raise ChannelAccessDeniedException(str(e)) from e
        except Exception as e:
            logger.error(f"Error deleting message {message_id} from channel {channel_id}: {e}")
            raise

    async def delete_channel_messages(
        self, channel_id: int, message_ids: list[int], account_id: int | None = None
    ) -> bool:
        """Delete multiple messages from a channel in a single MTProto call."""
        if not message_ids:
            return True
        client = self._get_client(account_id)
        try:
            await self._ensure_connected(client)
            entity = await client.get_input_entity(channel_id)
            await client.delete_messages(entity, message_ids)
            return True
        except FloodWaitError as e:
            raise FloodWaitDomainException(seconds=e.seconds) from e
        except (ChatAdminRequiredError, ChannelPrivateError, UserBannedInChannelError) as e:
            raise ChannelAccessDeniedException(str(e)) from e
        except Exception as e:
            logger.error(f"Error deleting messages from channel {channel_id}: {e}")
            raise

    async def edit_channel_message(
        self, channel_id: int, message_id: int, text: str, account_id: int | None = None
    ) -> ChannelMessage:
        """Edit the caption or text of an existing channel message."""
        client = self._get_client(account_id)
        try:
            await self._ensure_connected(client)
            entity = await client.get_input_entity(channel_id)
            edited = await client.edit_message(entity, message_id, text)
            media_type = None
            if getattr(edited, "photo", None):
                media_type = "photo"
            elif getattr(edited, "video", None):
                media_type = "video"
            elif getattr(edited, "document", None):
                media_type = "document"

            return ChannelMessage(
                id=edited.id,
                channel_id=channel_id,
                text=edited.message or "",
                media_type=media_type or "text",
                date=edited.date.strftime("%Y-%m-%d %H:%M") if edited.date else "",
            )
        except FloodWaitError as e:
            raise FloodWaitDomainException(seconds=e.seconds) from e
        except (ChatAdminRequiredError, ChannelPrivateError, UserBannedInChannelError) as e:
            raise ChannelAccessDeniedException(str(e)) from e
        except Exception as e:
            logger.error(f"Error editing message {message_id} in channel {channel_id}: {e}")
            raise

    async def get_messages_by_ids(
        self, channel_id: int, message_ids: list[int], account_id: int | None = None
    ) -> list[ChannelMessage]:
        """Fetch specific messages from a channel by their IDs."""
        client = self._get_client(account_id)
        try:
            await self._ensure_connected(client)
            entity = await client.get_input_entity(channel_id)
            msgs = await client.get_messages(entity, ids=message_ids)
            result = []
            for m in msgs:
                if not m:
                    continue
                media_type = "text"
                if getattr(m, "photo", None):
                    media_type = "photo"
                elif getattr(m, "video", None):
                    media_type = "video"
                elif getattr(m, "document", None):
                    media_type = "document"
                result.append(
                    ChannelMessage(
                        id=m.id,
                        channel_id=channel_id,
                        text=m.message or "",
                        media_type=media_type,
                        date=m.date.strftime("%Y-%m-%d %H:%M") if m.date else "",
                    )
                )
            return result
        except FloodWaitError as e:
            raise FloodWaitDomainException(seconds=e.seconds) from e
        except Exception as e:
            logger.error(f"Error fetching messages by IDs for channel {channel_id}: {e}")
            raise

    async def send_media_album(
        self,
        target_channel_id: int,
        source_channel_id: int,
        message_ids: list[int],
        caption: str,
        account_id: int | None = None,
        schedule_date: Any = None,
    ) -> list[int]:
        """Post multiple media items from source channel as a grouped Telegram album (MediaGroup).

        Enforces 2 <= len(message_ids) <= 10. Links media by reference without download if possible;
        otherwise falls back to download/upload.
        """
        if not message_ids or len(message_ids) < 2:
            raise ValueError("Telegram albums require at least 2 media items.")
        if len(message_ids) > 10:
            raise ValueError("Telegram albums allow a maximum of 10 media items.")

        client = self._get_client(account_id)
        await self._ensure_connected(client)

        try:
            # Fetch source messages
            messages = await client.get_messages(source_channel_id, ids=message_ids)
            # Retain non-null messages with media
            media_msgs = [m for m in messages if m and getattr(m, "media", None)]
            if len(media_msgs) < 2:
                raise ValueError(
                    f"Only {len(media_msgs)} valid media items found among the requested IDs. An album requires at least 2."
                )

            try:
                sent_msgs = await client.send_file(
                    target_channel_id,
                    file=media_msgs,
                    caption=caption or "",
                    schedule=schedule_date,
                )
                if isinstance(sent_msgs, list):
                    return [m.id for m in sent_msgs]
                return [sent_msgs.id]
            except (FloodWaitError, ChatAdminRequiredError, ChannelPrivateError, UserBannedInChannelError):
                raise
            except Exception as ref_err:
                logger.info(
                    f"Reference album send failed ({ref_err}), attempting resilient download/upload fallback..."
                )
                import tempfile
                import os

                downloaded_files = []
                try:
                    for m in media_msgs:
                        ext = ".mp4" if getattr(m, "video", None) else (".jpg" if getattr(m, "photo", None) else "")
                        with tempfile.NamedTemporaryFile(suffix=ext, delete=False) as tmp:
                            tmp_path = tmp.name
                        dl = await client.download_media(m, file=tmp_path)
                        downloaded_files.append(dl if dl and os.path.exists(dl) else tmp_path)

                    sent_msgs = await client.send_file(
                        target_channel_id,
                        file=downloaded_files,
                        caption=caption or "",
                        schedule=schedule_date,
                    )
                    if isinstance(sent_msgs, list):
                        return [m.id for m in sent_msgs]
                    return [sent_msgs.id]
                finally:
                    for f in downloaded_files:
                        if os.path.exists(f):
                            try:
                                os.remove(f)
                            except Exception:
                                pass
        except FloodWaitError as e:
            raise FloodWaitDomainException(seconds=e.seconds) from e
        except (ChatAdminRequiredError, ChannelPrivateError, UserBannedInChannelError) as e:
            raise ChannelAccessDeniedException(str(e)) from e
        except Exception as e:
            logger.error(f"Error publishing album to channel {target_channel_id}: {e}")
            raise

    async def get_entity_avatar(
        self, entity_id: int, account_id: int | None = None
    ) -> bytes | None:
        """Retrieve small profile photo / avatar thumbnail bytes for a user, group, or channel."""
        if entity_id in self._avatar_cache:
            return self._avatar_cache[entity_id]

        client = self._get_client(account_id)
        try:
            await self._ensure_connected(client)
            entity = await client.get_entity(entity_id)
            if not getattr(entity, "photo", None):
                self._avatar_cache[entity_id] = None
                return None

            photo_bytes = await client.download_profile_photo(
                entity, file=bytes, download_big=False
            )
            self._avatar_cache[entity_id] = photo_bytes
            return photo_bytes
        except Exception as e:
            logger.debug(f"Could not download avatar for entity {entity_id}: {e}")
            return None

    async def kick_chat_member(
        self, channel_id: int, user_id: int, account_id: int | None = None
    ) -> bool:
        """Kick/remove a member from a channel or supergroup."""
        client = self._get_client(account_id)
        await self._ensure_connected(client)
        try:
            from telethon.tl.functions.channels import EditBannedRequest
            from telethon.tl.types import ChatBannedRights

            # Temporarily ban to kick
            await client(
                EditBannedRequest(
                    channel=channel_id,
                    participant=user_id,
                    banned_rights=ChatBannedRights(until_date=None, view_messages=True),
                )
            )
            # Lift ban to leave them free to re-subscribe
            await client(
                EditBannedRequest(
                    channel=channel_id,
                    participant=user_id,
                    banned_rights=ChatBannedRights(until_date=None, view_messages=False),
                )
            )
            return True
        except FloodWaitError as e:
            raise FloodWaitDomainException(seconds=e.seconds) from e
        except Exception as e:
            logger.error(f"Error kicking user {user_id} from channel {channel_id}: {e}")
            return False

    async def create_channel_invite_link(
        self,
        channel_id: int,
        expire_date: int | None = None,
        member_limit: int = 1,
        request_needed: bool = False,
        title: str | None = None,
        account_id: int | None = None,
    ) -> str:
        """Create a single-use or approval-required invite link for a channel."""
        client = self._get_client(account_id)
        await self._ensure_connected(client)
        try:
            from telethon.tl.functions.messages import ExportChatInviteRequest
            kwargs: dict[str, Any] = {"peer": channel_id}
            if request_needed:
                kwargs["request_needed"] = True
                if title:
                    kwargs["title"] = title
            else:
                kwargs["usage_limit"] = member_limit
                if expire_date:
                    kwargs["expire_date"] = expire_date
                if title:
                    kwargs["title"] = title

            res = await client(ExportChatInviteRequest(**kwargs))
            return getattr(res, "link", "")
        except FloodWaitError as e:
            raise FloodWaitDomainException(seconds=e.seconds) from e
        except Exception as e:
            logger.error(f"Error creating invite link for channel {channel_id}: {e}")
            raise

    async def send_direct_message(
        self, recipient: str | int, text: str, account_id: int | None = None
    ) -> bool:
        """Send a direct private message to a Telegram user by username or user_id."""
        client = self._get_client(account_id)
        await self._ensure_connected(client)
        try:
            target = recipient.strip() if isinstance(recipient, str) else recipient
            await client.send_message(target, text)
            logger.info(f"Direct message sent successfully to {target} via account {account_id or 1}.")
            return True
        except FloodWaitError as e:
            logger.warning(f"Flood wait when sending DM to {recipient}: {e.seconds}s")
            raise FloodWaitDomainException(seconds=e.seconds) from e
        except Exception as e:
            logger.warning(f"Failed to send direct message to {recipient}: {e}")
            return False

    async def get_join_requests(
        self, channel_id: int, account_id: int | None = None
    ) -> list[dict]:
        """Fetch pending join requests for a channel via MTProto."""
        client = self._get_client(account_id)
        await self._ensure_connected(client)
        try:
            from telethon.tl.functions.messages import GetChatInviteImportersRequest
            from telethon.tl.types import InputUserEmpty

            res = await client(
                GetChatInviteImportersRequest(
                    peer=channel_id,
                    offset_date=None,
                    offset_user=InputUserEmpty(),
                    limit=50,
                    requested=True,
                )
            )

            user_map = {u.id: u for u in getattr(res, "users", [])}
            requests: list[dict] = []
            for imp in getattr(res, "importers", []):
                u = user_map.get(imp.user_id)
                requests.append({
                    "channel_id": channel_id,
                    "user_id": imp.user_id,
                    "date": imp.date.isoformat() if imp.date else None,
                    "about": getattr(imp, "about", None),
                    "first_name": getattr(u, "first_name", "") if u else "",
                    "last_name": getattr(u, "last_name", "") if u else "",
                    "username": getattr(u, "username", None) if u else None,
                })
            return requests
        except Exception as e:
            logger.warning(f"Error fetching join requests for channel {channel_id}: {e}")
            return []

    async def hide_join_request(
        self, channel_id: int, user_id: int, approved: bool = True, account_id: int | None = None
    ) -> bool:
        """Approve or reject a pending join request via MTProto."""
        client = self._get_client(account_id)
        await self._ensure_connected(client)
        try:
            from telethon.tl.functions.messages import HideChatJoinRequestRequest

            await client(
                HideChatJoinRequestRequest(
                    peer=channel_id,
                    user_id=user_id,
                    approved=approved,
                )
            )
            logger.info(
                f"Join request for user {user_id} in channel {channel_id} successfully {'approved' if approved else 'rejected'}."
            )
            return True
        except Exception as e:
            err_msg = str(e).lower()
            if "already a participant" in err_msg or "user_already_participant" in err_msg:
                logger.info(
                    f"User {user_id} is already a participant of channel {channel_id}. Treating as approved."
                )
                return True
            logger.error(
                f"Error {'approving' if approved else 'rejecting'} join request for user {user_id} in channel {channel_id}: {e}"
            )
            return False

    async def invite_user_to_channel(
        self, channel_id: int, user_id_or_username: str | int, account_id: int | None = None
    ) -> bool:
        """Directly invite/add a user to a channel or supergroup via MTProto."""
        client = self._get_client(account_id)
        await self._ensure_connected(client)
        try:
            from telethon.tl.functions.channels import InviteToChannelRequest
            target = user_id_or_username.strip() if isinstance(user_id_or_username, str) else user_id_or_username
            user_entity = await client.get_input_entity(target)
            channel_entity = await client.get_input_entity(channel_id)
            await client(InviteToChannelRequest(channel=channel_entity, users=[user_entity]))
            logger.info(f"Successfully invited user {target} directly to channel {channel_id}.")
            return True
        except Exception as e:
            logger.warning(f"Could not directly invite {user_id_or_username} to channel {channel_id}: {e}")
            raise

    async def broadcast_message(
        self,
        target_ids: list[int],
        text: str,
        media_paths: list[str] | None = None,
        account_id: int | None = None,
        delay_seconds: float = 1.0,
    ) -> dict[str, Any]:
        """
        Broadcast a message (with optional media/album) to multiple channels/groups with rate-limiting pacing
        and automated multi-account failover/rotation on FloodWaitError.
        """
        curr_account_id = account_id
        client = self._get_client(curr_account_id)
        await self._ensure_connected(client)
        if curr_account_id is None and self.pool:
            curr_account_id = self.pool.get_account_id_for_client(client)

        results = []
        successful_count = 0
        failed_count = 0

        async def _send_to_target(c: TelegramClient, tid: int) -> int | None:
            try:
                target_entity = await c.get_input_entity(tid)
            except Exception:
                target_entity = await c.get_entity(tid)

            if media_paths and len(media_paths) > 1:
                sent = await c.send_file(
                    target_entity,
                    file=media_paths,
                    caption=text or "",
                )
                return sent[0].id if isinstance(sent, list) and sent else getattr(sent, "id", None)
            elif media_paths and len(media_paths) == 1:
                sent = await c.send_file(
                    target_entity,
                    file=media_paths[0],
                    caption=text or "",
                )
                return getattr(sent, "id", None)
            else:
                sent = await c.send_message(
                    target_entity,
                    text or "",
                )
                return getattr(sent, "id", None)

        for i, target_id in enumerate(target_ids):
            try:
                sent_id = await _send_to_target(client, target_id)
                results.append({
                    "target_id": target_id,
                    "message_id": sent_id,
                    "status": "success",
                    "error": None,
                })
                successful_count += 1

            except FloodWaitError as fwe:
                logger.warning(
                    f"FloodWait on account #{curr_account_id} while broadcasting to target {target_id}: {fwe.seconds}s"
                )
                rotated = False
                if self.pool and curr_account_id is not None:
                    self.pool.mark_flood_wait(curr_account_id, fwe.seconds)
                    alt = self.pool.get_available_client(
                        tenant_id=self.tenant_id,
                        exclude_account_id=curr_account_id,
                    )
                    if alt:
                        new_acc_id, new_acc_name, new_client = alt
                        logger.info(
                            f"Smart Failover: Rotating broadcast from account #{curr_account_id} "
                            f"to account #{new_acc_id} ('{new_acc_name}') due to FloodWait ({fwe.seconds}s)."
                        )
                        curr_account_id = new_acc_id
                        client = new_client
                        await self._ensure_connected(client)
                        try:
                            sent_id = await _send_to_target(client, target_id)
                            results.append({
                                "target_id": target_id,
                                "message_id": sent_id,
                                "status": "success",
                                "error": None,
                                "recovered_by_account": new_acc_id,
                            })
                            successful_count += 1
                            rotated = True
                        except Exception as retry_err:
                            logger.warning(
                                f"Retry failed with rotated account #{new_acc_id} for target {target_id}: {retry_err}"
                            )

                if not rotated:
                    results.append({
                        "target_id": target_id,
                        "message_id": None,
                        "status": "failed",
                        "error": f"FloodWait ({fwe.seconds}s)",
                    })
                    failed_count += 1
                    if fwe.seconds <= 10:
                        await asyncio.sleep(fwe.seconds)

            except Exception as e:
                logger.warning(f"Error broadcasting to target {target_id}: {e}")
                results.append({
                    "target_id": target_id,
                    "message_id": None,
                    "status": "failed",
                    "error": str(e),
                })
                failed_count += 1

            if i < len(target_ids) - 1 and delay_seconds > 0:
                await asyncio.sleep(delay_seconds)

        return {
            "total_targets": len(target_ids),
            "successful_count": successful_count,
            "failed_count": failed_count,
            "results": results,
        }

    async def click_message_button(
        self,
        chat_id: int,
        message_id: int,
        button_text: str | None = None,
        row: int | None = None,
        col: int | None = None,
        account_id: int | None = None,
    ) -> bool:
        """Click an inline keyboard button on a message (via callback or text)."""
        client = self._get_client(account_id)
        await self._ensure_connected(client)
        try:
            try:
                entity = await client.get_input_entity(chat_id)
            except Exception:
                entity = await client.get_entity(chat_id)

            msg = await client.get_messages(entity, ids=message_id)
            if not msg:
                return False

            if row is not None and col is not None and msg.reply_markup and hasattr(msg.reply_markup, "rows"):
                await msg.click(row, col)
                return True
            elif button_text:
                await msg.click(text=button_text)
                return True
            elif row is not None:
                await msg.click(row)
                return True
            return False
        except Exception as e:
            logger.warning(f"Error clicking message button on msg {message_id} in {chat_id}: {e}")
            return False

    async def rotate_account_on_flood_wait(
        self,
        account_id: int | None,
        flood_wait_seconds: int,
        tenant_id: str | None = None,
    ) -> tuple[int, str] | None:
        """
        Marks the current account as on FloodWait cooldown and attempts to find an alternative
        connected client from the pool. Returns (new_account_id, new_account_name) if available.
        """
        if not self.pool:
            return None

        tid = tenant_id or self.tenant_id
        if account_id is not None:
            self.pool.mark_flood_wait(account_id, flood_wait_seconds)

        alt = self.pool.get_available_client(
            tenant_id=tid,
            exclude_account_id=account_id,
        )
        if alt:
            new_id, new_name, _ = alt
            logger.info(
                f"FailoverPool: Rotated from account #{account_id} to #{new_id} ('{new_name}') due to FloodWait ({flood_wait_seconds}s)"
            )
            return (new_id, new_name)
        return None

    def _parse_invite_target(self, target: str) -> tuple[str, str]:
        """Parses an invite string into ('hash', raw_hash) or ('username', clean_username)."""
        clean = target.strip()
        hash_match = re.search(r'(?:(?:https?:\/\/)?t\.me\/(?:\+|joinchat\/)|\+)([a-zA-Z0-9_-]+)', clean)
        if hash_match:
            return ("hash", hash_match.group(1))

        user_match = re.search(r'(?:https?:\/\/)?t\.me\/([a-zA-Z0-9_]{4,})', clean)
        if user_match:
            return ("username", user_match.group(1))

        if clean.startswith("@"):
            return ("username", clean[1:])

        if re.fullmatch(r'[a-zA-Z0-9_]{4,}', clean):
            return ("username", clean)

        return ("unknown", clean)

    async def forward_messages(
        self,
        source_chat_id: int,
        target_chat_ids: list[int] | int,
        message_ids: list[int],
        account_id: int | None = None,
    ) -> list[int]:
        """Forward messages to one or multiple destination chats/channels."""
        client = self._get_client(account_id)
        source_entity = await client.get_entity(source_chat_id)
        targets = [target_chat_ids] if isinstance(target_chat_ids, int) else target_chat_ids
        forwarded_ids: list[int] = []

        for target_id in targets:
            try:
                target_entity = await client.get_entity(target_id)
                res = await client.forward_messages(
                    entity=target_entity,
                    messages=message_ids,
                    from_peer=source_entity,
                )
                if isinstance(res, list):
                    forwarded_ids.extend([m.id for m in res if hasattr(m, "id")])
                elif hasattr(res, "id"):
                    forwarded_ids.append(res.id)
            except Exception as e:
                logger.error(f"Error forwarding messages {message_ids} to {target_id}: {e}")
                raise

        return forwarded_ids

    async def check_chat_invite(
        self,
        invite_url_or_hash: str,
        account_id: int | None = None,
    ) -> dict[str, Any]:
        """Check/inspect a private or public Telegram invite link before joining."""
        client = self._get_client(account_id)
        kind, value = self._parse_invite_target(invite_url_or_hash)

        from telethon.tl.types import ChatInvite, ChatInviteAlready
        from telethon.tl.functions.messages import CheckChatInviteRequest

        if kind == "hash":
            try:
                invite = await client(CheckChatInviteRequest(hash=value))
                if isinstance(invite, ChatInviteAlready):
                    chat = invite.chat
                    return {
                        "already_joined": True,
                        "chat_id": getattr(chat, "id", None),
                        "title": getattr(chat, "title", "Canal / Grupo Privado"),
                        "type": "channel" if getattr(chat, "broadcast", False) else "group",
                        "participants_count": getattr(chat, "participants_count", None),
                        "about": getattr(chat, "about", None),
                        "hash": value,
                    }
                elif isinstance(invite, ChatInvite):
                    return {
                        "already_joined": False,
                        "title": getattr(invite, "title", "Invitación a Grupo / Canal"),
                        "type": "channel" if getattr(invite, "channel", False) else "group",
                        "participants_count": getattr(invite, "participants_count", None),
                        "about": getattr(invite, "about", None),
                        "hash": value,
                        "is_public": False,
                    }
            except Exception as e:
                logger.warning(f"CheckChatInviteRequest failed for hash '{value}': {e}")
                return {
                    "already_joined": False,
                    "title": "Enlace de Invitación Privado",
                    "hash": value,
                    "error": str(e),
                }

        elif kind == "username":
            try:
                entity = await client.get_entity(value)
                return {
                    "already_joined": True,
                    "chat_id": getattr(entity, "id", None),
                    "title": getattr(entity, "title", getattr(entity, "first_name", value)),
                    "username": getattr(entity, "username", value),
                    "type": "channel" if getattr(entity, "broadcast", False) else "group",
                    "participants_count": getattr(entity, "participants_count", None),
                    "about": getattr(entity, "about", None),
                    "is_public": True,
                }
            except Exception as e:
                logger.warning(f"Resolve username entity failed for '{value}': {e}")
                return {
                    "already_joined": False,
                    "title": f"@{value}",
                    "username": value,
                    "is_public": True,
                    "error": str(e),
                }

        return {"error": "Formato de enlace no reconocido", "raw": invite_url_or_hash}

    async def join_chat_invite(
        self,
        invite_url_or_hash: str,
        account_id: int | None = None,
    ) -> dict[str, Any]:
        """Join a private chat invite link or public channel/group."""
        client = self._get_client(account_id)
        kind, value = self._parse_invite_target(invite_url_or_hash)

        from telethon.tl.functions.messages import ImportChatInviteRequest
        from telethon.tl.functions.channels import JoinChannelRequest
        from telethon.errors import UserAlreadyParticipantError

        if kind == "hash":
            try:
                updates = await client(ImportChatInviteRequest(hash=value))
                chat = updates.chats[0] if getattr(updates, "chats", None) else None
                return {
                    "success": True,
                    "already_joined": False,
                    "chat_id": getattr(chat, "id", None),
                    "title": getattr(chat, "title", ""),
                }
            except UserAlreadyParticipantError:
                return {
                    "success": True,
                    "already_joined": True,
                    "message": "Ya eres miembro de este chat / grupo.",
                }
            except Exception as e:
                logger.error(f"ImportChatInviteRequest failed for hash '{value}': {e}")
                raise

        elif kind == "username":
            try:
                entity = await client.get_entity(value)
                await client(JoinChannelRequest(entity))
                return {
                    "success": True,
                    "already_joined": False,
                    "chat_id": getattr(entity, "id", None),
                    "title": getattr(entity, "title", value),
                }
            except UserAlreadyParticipantError:
                return {
                    "success": True,
                    "already_joined": True,
                    "message": "Ya eres miembro de este canal / grupo.",
                }
            except Exception as e:
                logger.error(f"JoinChannelRequest failed for '{value}': {e}")
                raise

        raise ValueError(f"Formato de invitación no válido: {invite_url_or_hash}")

    async def get_chat_full_info(
        self,
        chat_id: int,
        account_id: int | None = None,
    ) -> dict[str, Any]:
        """Retrieve full details, bio/description, participant count, and invite links for a chat/channel/user."""
        client = self._get_client(account_id)
        entity = await client.get_entity(chat_id)

        info: dict[str, Any] = {
            "id": getattr(entity, "id", chat_id),
            "title": getattr(
                entity,
                "title",
                f"{getattr(entity, 'first_name', '')} {getattr(entity, 'last_name', '')}".strip() or "Chat",
            ),
            "username": getattr(entity, "username", None),
            "type": (
                "channel"
                if getattr(entity, "broadcast", False)
                else ("group" if getattr(entity, "megagroup", False) or hasattr(entity, "participants_count") else "user")
            ),
            "participants_count": getattr(entity, "participants_count", None),
            "online_count": None,
            "about": None,
            "invite_link": None,
            "pinned_message_id": None,
            "is_creator": getattr(entity, "creator", False),
            "is_admin": getattr(entity, "admin_rights", None) is not None,
            "can_change_info": (
                getattr(entity, "creator", False)
                or (
                    getattr(entity, "admin_rights", None) is not None
                    and getattr(entity.admin_rights, "change_info", False)
                )
            ),
            "phone": None,
            "is_bot": getattr(entity, "bot", False),
            "avatar_color": None,
        }

        from telethon.tl.functions.channels import GetFullChannelRequest
        from telethon.tl.functions.users import GetFullUserRequest
        from telethon.tl.functions.messages import GetFullChatRequest

        if getattr(entity, "broadcast", False) or getattr(entity, "megagroup", False):
            try:
                full = await client(GetFullChannelRequest(entity))
                full_chat = full.full_chat
                info["about"] = getattr(full_chat, "about", None)
                info["participants_count"] = getattr(full_chat, "participants_count", info["participants_count"])
                info["admins_count"] = getattr(full_chat, "admins_count", None)
                info["pinned_message_id"] = getattr(full_chat, "pinned_msg_id", None)
                if getattr(full_chat, "exported_invite", None):
                    info["invite_link"] = getattr(full_chat.exported_invite, "link", None)
            except Exception as e:
                logger.warning(f"GetFullChannelRequest failed for {chat_id}: {e}")
        elif isinstance(entity, types.User):
            try:
                full = await client(GetFullUserRequest(entity))
                info["about"] = getattr(full.full_user, "about", None)
                info["phone"] = getattr(entity, "phone", None)
            except Exception as e:
                logger.warning(f"GetFullUserRequest failed for user {chat_id}: {e}")
        else:
            try:
                raw_id = entity.id if hasattr(entity, "id") else chat_id
                full = await client(GetFullChatRequest(chat_id=raw_id))
                full_chat = full.full_chat
                info["about"] = getattr(full_chat, "about", None)
                info["participants_count"] = getattr(full_chat, "participants_count", info["participants_count"])
                if getattr(full_chat, "exported_invite", None):
                    info["invite_link"] = getattr(full_chat.exported_invite, "link", None)
            except Exception as e:
                logger.warning(f"GetFullChatRequest failed for basic chat {chat_id}: {e}")

        return info

    async def update_chat_photo(
        self,
        chat_id: int,
        file_path: str,
        account_id: int | None = None,
    ) -> bool:
        """Upload and update the profile/avatar photo of a chat, channel, or user."""
        client = self._get_client(account_id)
        entity = await client.get_entity(chat_id)
        uploaded = await client.upload_file(file_path)

        from telethon.tl.types import InputChatUploadedPhoto
        from telethon.tl.functions.channels import EditPhotoRequest
        from telethon.tl.functions.photos import UploadProfilePhotoRequest
        from telethon.tl.functions.messages import EditChatPhotoRequest

        photo_arg = InputChatUploadedPhoto(file=uploaded)

        if getattr(entity, "broadcast", False) or getattr(entity, "megagroup", False):
            await client(EditPhotoRequest(channel=entity, photo=photo_arg))
        elif isinstance(entity, types.User) and getattr(entity, "is_self", False):
            await client(UploadProfilePhotoRequest(file=uploaded))
        else:
            raw_id = entity.id if hasattr(entity, "id") else chat_id
            await client(EditChatPhotoRequest(chat_id=raw_id, photo=photo_arg))

        # Evict local avatar cache
        self._avatar_cache.pop(chat_id, None)
        return True

    def _parse_message_link(self, target: str) -> tuple[str, str | int, int] | None:
        """Parses a message permalink into ('private_channel'|'public_chat', channel_target, message_id)."""
        clean = target.strip()
        # Private channel format: t.me/c/<channel_id>/<message_id>
        c_match = re.search(r'(?:https?:\/\/)?(?:t\.me|telegram\.me)\/c\/(\d+)\/(\d+)', clean)
        if c_match:
            return ("private_channel", int(c_match.group(1)), int(c_match.group(2)))

        # Public chat format: t.me/<username>/<message_id>
        u_match = re.search(r'(?:(?:https?:\/\/)?(?:t\.me|telegram\.me)\/|@)?([a-zA-Z0-9_]{4,})\/(\d+)', clean)
        if u_match:
            return ("public_chat", u_match.group(1), int(u_match.group(2)))

        return None

    async def resolve_message_link(
        self,
        url_or_path: str,
        account_id: int | None = None,
    ) -> dict[str, Any]:
        """Resolve a Telegram message permalink (e.g. t.me/username/123 or t.me/c/123/456) and fetch its message."""
        client = self._get_client(account_id)
        await self._ensure_connected(client)

        parsed = self._parse_message_link(url_or_path)
        if not parsed:
            return {
                "success": False,
                "error": "El formato del enlace no corresponde a un mensaje de Telegram válido (ej: t.me/canal/123 o t.me/c/123/456).",
            }

        kind, channel_target, message_id = parsed

        try:
            if kind == "private_channel":
                target_peer = int(f"-100{channel_target}")
                entity = await client.get_entity(target_peer)
            else:
                entity = await client.get_entity(channel_target)
        except Exception as e:
            logger.warning(f"Failed to resolve entity for message link '{url_or_path}': {e}")
            return {
                "success": False,
                "error": f"No se pudo acceder al canal o chat: {e}",
            }

        try:
            raw_msg = await client.get_messages(entity, ids=message_id)
            if isinstance(raw_msg, list):
                raw_msg = raw_msg[0] if raw_msg else None

            if not raw_msg:
                return {
                    "success": False,
                    "error": f"El mensaje #{message_id} no fue encontrado o ha sido eliminado.",
                }

            sender_name = "Desconocido"
            if raw_msg.sender:
                first = getattr(raw_msg.sender, "first_name", "") or ""
                last = getattr(raw_msg.sender, "last_name", "") or ""
                title = getattr(raw_msg.sender, "title", "") or ""
                sender_name = f"{first} {last}".strip() or title or "Usuario"
            elif getattr(raw_msg, "post", False):
                sender_name = "Canal"

            media_type = None
            if getattr(raw_msg, "video", None):
                media_type = "video"
            elif getattr(raw_msg, "photo", None):
                media_type = "photo"
            elif getattr(raw_msg, "document", None):
                media_type = "document"

            date_str = raw_msg.date.strftime("%H:%M") if getattr(raw_msg, "date", None) else ""
            is_outgoing = bool(getattr(raw_msg, "out", False))

            buttons_matrix: list[list[dict]] | None = None
            if getattr(raw_msg, "reply_markup", None) and hasattr(raw_msg.reply_markup, "rows"):
                buttons_matrix = []
                for row_idx, row in enumerate(raw_msg.reply_markup.rows):
                    row_items = []
                    for col_idx, b in enumerate(row.buttons):
                        b_type = getattr(b, "type", None)
                        b_url = getattr(b, "url", None) or (getattr(b_type, "url", None) if b_type else None)
                        b_data = getattr(b, "data", None) or (getattr(b_type, "data", None) if b_type else None)
                        row_items.append({
                            "text": b.text,
                            "url": b_url,
                            "has_callback": bool(b_data),
                            "row": row_idx,
                            "col": col_idx,
                        })
                    if row_items:
                        buttons_matrix.append(row_items)

            chat_id = getattr(entity, "id", None)
            if hasattr(entity, "broadcast") or hasattr(entity, "megagroup"):
                if chat_id and not str(chat_id).startswith("-100"):
                    chat_id = int(f"-100{chat_id}")

            chat_title = getattr(entity, "title", None) or getattr(entity, "first_name", "") or str(channel_target)
            chat_username = getattr(entity, "username", None)

            resolved_text = self._extract_message_text(raw_msg)
            if not resolved_text and media_type:
                resolved_text = f"[{media_type.capitalize()}]"

            return {
                "success": True,
                "chat_id": chat_id,
                "chat_title": chat_title,
                "chat_username": chat_username,
                "message_id": message_id,
                "message": {
                    "id": raw_msg.id,
                    "sender": sender_name,
                    "text": resolved_text,
                    "date": date_str,
                    "is_outgoing": is_outgoing,
                    "is_read": True,
                    "media_type": media_type,
                    "buttons": buttons_matrix,
                },
            }
        except Exception as e:
            logger.error(f"Error fetching message #{message_id} from {channel_target}: {e}")
            return {
                "success": False,
                "error": f"Error al obtener el mensaje: {e}",
            }

    async def open_bot_start(
        self,
        bot_username: str,
        start_param: str | None = None,
        account_id: int | None = None,
    ) -> dict[str, Any]:
        """Start a conversation with a Telegram bot, sending /start [payload] and returning chat details."""
        client = self._get_client(account_id)
        await self._ensure_connected(client)

        clean_username = bot_username.strip().lstrip("@")
        if not clean_username:
            return {"success": False, "error": "Nombre de usuario del bot inválido"}

        try:
            entity = await client.get_entity(clean_username)
            chat_id = getattr(entity, "id", None)
            chat_title = getattr(entity, "title", None) or getattr(entity, "first_name", "") or clean_username
            chat_username = getattr(entity, "username", clean_username)

            text_to_send = f"/start {start_param.strip()}" if start_param and start_param.strip() else "/start"
            sent_msg = await client.send_message(entity, text_to_send)

            return {
                "success": True,
                "chat_id": chat_id,
                "chat_title": chat_title,
                "chat_username": chat_username,
                "sent_message_id": getattr(sent_msg, "id", None),
            }
        except Exception as e:
            logger.error(f"Error opening bot @{clean_username} with start '{start_param}': {e}")
            return {
                "success": False,
                "error": f"No se pudo iniciar conversación con el bot: {e}",
            }

    async def extract_chat_hashtags(
        self,
        chat_id: int,
        limit: int = 500,
        account_id: int | None = None,
    ) -> dict[str, Any]:
        """Scan chat history, extract unique #hashtags with counts, and generate a structured directory template."""
        from telethon.tl.types import MessageEntityHashtag

        client = self._get_client(account_id)
        await self._ensure_connected(client)

        tag_stats: dict[str, dict[str, Any]] = {}
        scanned_count = 0
        iter_limit = None if (limit is None or limit <= 0) else limit

        try:
            async for msg in client.iter_messages(chat_id, limit=iter_limit):
                scanned_count += 1
                text = ""
                raw_text = getattr(msg, "raw_text", None)
                msg_text = getattr(msg, "message", None)
                if isinstance(raw_text, str) and raw_text:
                    text = raw_text
                elif isinstance(msg_text, str) and msg_text:
                    text = msg_text
                else:
                    extracted = self._extract_message_text(msg)
                    if isinstance(extracted, str):
                        text = extracted

                if not text:
                    continue

                extracted_tags: set[str] = set()

                # 1. Native Telegram MessageEntityHashtag extraction with UTF-16 offset safety
                if getattr(msg, "entities", None):
                    for ent in msg.entities:
                        if isinstance(ent, MessageEntityHashtag):
                            try:
                                utf16_bytes = text.encode("utf-16-le")
                                start = ent.offset * 2
                                end = (ent.offset + ent.length) * 2
                                ent_str = utf16_bytes[start:end].decode("utf-16-le", errors="ignore").strip()
                                matches = re.findall(r'#?([a-zA-Z0-9_\u00C0-\u017F\u0400-\u04FF]+)', ent_str)
                                for m in matches:
                                    if m.strip():
                                        extracted_tags.add(f"#{m.strip()}")
                            except Exception:
                                pass

                # 2. Comprehensive Unicode regex for hashtags in Spanish and international characters
                regex_matches = re.findall(r'#([a-zA-Z0-9_\u00C0-\u017F\u0400-\u04FF]+)', text)
                for raw_tag in regex_matches:
                    if raw_tag.strip():
                        extracted_tags.add(f"#{raw_tag.strip()}")

                for clean_tag in extracted_tags:
                    if " " in clean_tag or "\n" in clean_tag or not re.match(r"^#[a-zA-Z0-9_\u00C0-\u017F\u0400-\u04FF]+$", clean_tag):
                        continue
                    lower_key = clean_tag.lower()
                    if lower_key not in tag_stats:
                        tag_stats[lower_key] = {
                            "tag": clean_tag,
                            "count": 0,
                            "sample_message_ids": [],
                        }
                    tag_stats[lower_key]["count"] += 1
                    if (
                        msg.id not in tag_stats[lower_key]["sample_message_ids"]
                        and len(tag_stats[lower_key]["sample_message_ids"]) < 5
                    ):
                        tag_stats[lower_key]["sample_message_ids"].append(msg.id)

            sorted_tags = sorted(tag_stats.values(), key=lambda x: x["count"], reverse=True)

            template_lines = [
                "📌 **ÍNDICE DE ETIQUETAS Y CONTENIDO**",
                "",
                "Hacé clic en cualquier etiqueta para filtrar y navegar las publicaciones del canal:",
                "",
            ]
            for item in sorted_tags:
                template_lines.append(f"🔹 {item['tag']} ({item['count']} publicaciones)")

            if not sorted_tags:
                template_lines.append("*(No se encontraron etiquetas # en el historial analizado)*")

            template_lines.append("")
            template_lines.append("💡 *Tip: Al tocar un hashtag podés saltar directamente a sus mensajes.*")
            suggested_message = "\n".join(template_lines)

            return {
                "success": True,
                "chat_id": chat_id,
                "limit": limit,
                "scanned_messages": scanned_count,
                "total_hashtags": len(sorted_tags),
                "hashtags": sorted_tags,
                "suggested_message": suggested_message,
            }
        except Exception as e:
            logger.error(f"Error extracting hashtags from chat {chat_id}: {e}")
            return {
                "success": False,
                "error": f"Error al extraer hashtags del canal: {e}",
                "limit": limit,
                "scanned_messages": scanned_count,
                "total_hashtags": 0,
                "hashtags": [],
                "suggested_message": "",
            }
