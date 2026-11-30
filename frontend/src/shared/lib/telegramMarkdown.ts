/**
 * Telegram formatting helpers for the Markdown flavour that Telethon parses by default:
 * **bold**, __italic__, ~~strike~~, `code` and [text](url).
 * Telegram has no headings: a "title" is bold text.
 */

export type FormatKind = "bold" | "italic" | "strike" | "code" | "link" | "heading";

export interface FormatResult {
  text: string;
  selectionStart: number;
  selectionEnd: number;
}

export type TelegramSegment =
  | { type: "text" | "bold" | "italic" | "strike" | "code"; text: string }
  | { type: "link"; text: string; url: string };

const MARKERS: Record<Exclude<FormatKind, "link">, string> = {
  bold: "**",
  heading: "**",
  italic: "__",
  strike: "~~",
  code: "`",
};

const PLACEHOLDER_TEXT = "texto";
const PLACEHOLDER_URL = "https://";

export function applyFormat(text: string, start: number, end: number, kind: FormatKind): FormatResult {
  const selected = text.slice(start, end);

  if (kind === "link") {
    const label = selected || PLACEHOLDER_TEXT;
    const next = `${text.slice(0, start)}[${label}](${PLACEHOLDER_URL})${text.slice(end)}`;
    const urlStart = start + label.length + 3;
    return { text: next, selectionStart: urlStart, selectionEnd: urlStart + PLACEHOLDER_URL.length };
  }

  const marker = MARKERS[kind];
  const len = marker.length;

  // Toggle off: markers right outside the selection.
  if (selected && text.slice(start - len, start) === marker && text.slice(end, end + len) === marker) {
    return {
      text: text.slice(0, start - len) + selected + text.slice(end + len),
      selectionStart: start - len,
      selectionEnd: end - len,
    };
  }

  // Toggle off: the selection itself includes the markers.
  if (selected.length > len * 2 && selected.startsWith(marker) && selected.endsWith(marker)) {
    const inner = selected.slice(len, selected.length - len);
    return {
      text: text.slice(0, start) + inner + text.slice(end),
      selectionStart: start,
      selectionEnd: start + inner.length,
    };
  }

  const body = selected || PLACEHOLDER_TEXT;
  return {
    text: `${text.slice(0, start)}${marker}${body}${marker}${text.slice(end)}`,
    selectionStart: start + len,
    selectionEnd: start + len + body.length,
  };
}

// Order matters: code first so nothing is formatted inside it.
const TOKEN =
  /`([^`\n]+)`|\[([^\]\n]+)\]\(([^)\s]+)\)|\*\*([^*]+?)\*\*|__([^_]+?)__|~~([^~]+?)~~/g;

export function parseTelegramMarkdown(input: string): TelegramSegment[] {
  const segments: TelegramSegment[] = [];
  let last = 0;

  for (const m of input.matchAll(TOKEN)) {
    const index = m.index ?? 0;
    if (index > last) segments.push({ type: "text", text: input.slice(last, index) });

    if (m[1] !== undefined) segments.push({ type: "code", text: m[1] });
    else if (m[2] !== undefined) segments.push({ type: "link", text: m[2], url: m[3] });
    else if (m[4] !== undefined) segments.push({ type: "bold", text: m[4] });
    else if (m[5] !== undefined) segments.push({ type: "italic", text: m[5] });
    else if (m[6] !== undefined) segments.push({ type: "strike", text: m[6] });

    last = index + m[0].length;
  }

  if (last < input.length) segments.push({ type: "text", text: input.slice(last) });
  return segments.length > 0 ? segments : [];
}

/** Characters a reader sees (Telegram's 1024/4096 limits apply to this, not to the markers). */
export function visibleLength(input: string): number {
  return parseTelegramMarkdown(input).reduce((sum, s) => sum + s.text.length, 0);
}
