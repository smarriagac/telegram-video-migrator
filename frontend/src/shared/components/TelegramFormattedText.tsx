import React from "react";
import { parseTelegramMarkdown } from "@/shared/lib/telegramMarkdown";

const SAFE_URL = /^(https?:\/\/|tg:|mailto:)/i;

interface TelegramFormattedTextProps {
  text: string;
  /** Renders the unformatted segments (e.g. to highlight hashtags and mentions). */
  renderPlain?: (text: string) => React.ReactNode;
}

export const TelegramFormattedText: React.FC<TelegramFormattedTextProps> = ({ text, renderPlain }) => (
  <>
    {parseTelegramMarkdown(text).map((segment, i) => {
      switch (segment.type) {
        case "bold":
          return <strong key={i} className="font-bold">{segment.text}</strong>;
        case "italic":
          return <em key={i}>{segment.text}</em>;
        case "strike":
          return <s key={i}>{segment.text}</s>;
        case "code":
          return (
            <code key={i} className="font-mono text-[0.92em] px-1 py-0.5 rounded bg-black/30">
              {segment.text}
            </code>
          );
        case "link":
          if (!SAFE_URL.test(segment.url)) {
            return <span key={i} className="text-primary underline">{segment.text}</span>;
          }
          return (
            <a
              key={i}
              href={segment.url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary underline break-all font-medium"
            >
              {segment.text}
            </a>
          );
        default:
          return <React.Fragment key={i}>{renderPlain ? renderPlain(segment.text) : segment.text}</React.Fragment>;
      }
    })}
  </>
);
