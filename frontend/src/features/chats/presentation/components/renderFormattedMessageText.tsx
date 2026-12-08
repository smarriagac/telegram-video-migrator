import React from "react";
import {
  ExternalLink,
} from "lucide-react";
import { Button } from "@/shared/components/ui/button";

export const renderFormattedMessageText = (
  text: string,
  onTelegramLinkClick: (url: string) => void,
  onMessagePermalinkClick?: (url: string) => void,
  onHashtagClick?: (tag: string, sourceMessageId?: number) => void,
  sourceMessageId?: number
) => {
  if (!text) return null;

  const urlRegex = /(https?:\/\/[^\s]+|t\.me\/[^\s]+|\+[a-zA-Z0-9_-]{8,})/gi;
  const parts = text.split(urlRegex);

  return parts.map((part, idx) => {
    if (!part) return null;

    const isTg =
      part.startsWith("+") ||
      part.includes("t.me/") ||
      part.includes("telegram.me/");

    const isHttp = /^https?:\/\//i.test(part);

    if (isTg || isHttp) {
      const fullUrl = part.startsWith("t.me/")
        ? `https://${part}`
        : part.startsWith("+")
        ? `https://t.me/${part}`
        : part;

      if (isTg) {
        // Telegram Message Permalink (e.g. t.me/canal/123 or t.me/c/123/456)
        const isMessagePermalink = /(?:(?:https?:\/\/)?(?:t\.me|telegram\.me)\/(?:c\/\d+|[a-zA-Z0-9_]{4,})\/\d+)/i.test(fullUrl);

        if (isMessagePermalink && onMessagePermalinkClick) {
          const msgMatch = fullUrl.match(/\d+$/);
          const msgNum = msgMatch ? msgMatch[0] : null;

          return (
            <Button variant="ghost"
              key={idx}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onMessagePermalinkClick(fullUrl);
              }}
              className="h-auto whitespace-normal hover:bg-transparent inline-flex items-center gap-1 font-mono text-cyan-300 hover:text-cyan-100 underline underline-offset-2 font-semibold bg-cyan-950/70 hover:bg-cyan-900/80 px-1.5 py-0.5 rounded transition-colors cursor-pointer select-text mx-0.5 border border-cyan-500/40 shadow-xs"
              title={`Saltar al mensaje ${msgNum ? `#${msgNum}` : ""} en Telegram Hub`}
            >
              <span>{part}</span>
              <ExternalLink className="w-2.5 h-2.5 inline shrink-0 opacity-80" />
            </Button>
          );
        }

        return (
          <Button variant="ghost"
            key={idx}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onTelegramLinkClick(fullUrl);
            }}
            className="h-auto whitespace-normal hover:bg-transparent inline-flex items-center gap-1 font-mono text-cyan-400 hover:text-cyan-300 underline underline-offset-2 font-medium bg-cyan-500/10 hover:bg-cyan-500/20 px-1 py-0.5 rounded transition-colors cursor-pointer select-text mx-0.5"
            title="Abrir o unirse en Telegram Hub"
          >
            <span>{part}</span>
            <ExternalLink className="w-2.5 h-2.5 inline shrink-0 opacity-70" />
          </Button>
        );
      }

      return (
        <a
          key={idx}
          href={fullUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="text-primary hover:text-primary/80 underline underline-offset-2 transition-colors inline-flex items-center gap-0.5"
        >
          <span>{part}</span>
          <ExternalLink className="w-2.5 h-2.5 inline shrink-0 opacity-60" />
        </a>
      );
    }

    // Process non-URL parts for hashtags and bold markdown (**text**)
    const tokenRegex = /(#[a-zA-Z0-9_ñáéíóúÁÉÍÓÚ]+|\*\*.*?\*\*)/g;
    const subParts = part.split(tokenRegex);

    return (
      <React.Fragment key={idx}>
        {subParts.map((subPart, subIdx) => {
          if (!subPart) return null;

          if (subPart.startsWith("#") && /^#[a-zA-Z0-9_ñáéíóúÁÉÍÓÚ]+$/.test(subPart)) {
            return (
              <Button variant="ghost"
                key={`${idx}-${subIdx}`}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (onHashtagClick) {
                    onHashtagClick(subPart, sourceMessageId);
                  }
                }}
                className="h-auto whitespace-normal hover:bg-transparent inline-flex items-center text-pink-400 hover:text-pink-300 font-semibold hover:underline cursor-pointer px-1 py-0.2 rounded hover:bg-pink-500/15 transition-colors font-mono select-text mx-0.5 border border-pink-500/20 bg-pink-500/5"
                title={`Buscar ${subPart} en este chat`}
              >
                {subPart}
              </Button>
            );
          }

          if (subPart.startsWith("**") && subPart.endsWith("**") && subPart.length >= 4) {
            const inner = subPart.slice(2, -2);
            if (inner.startsWith("#") && /^#[a-zA-Z0-9_ñáéíóúÁÉÍÓÚ]+$/.test(inner)) {
              return (
                <Button variant="ghost"
                  key={`${idx}-${subIdx}`}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (onHashtagClick) {
                      onHashtagClick(inner);
                    }
                  }}
                  className="h-auto whitespace-normal hover:bg-transparent inline-flex items-center text-pink-400 hover:text-pink-300 font-bold hover:underline cursor-pointer px-1 py-0.2 rounded hover:bg-pink-500/20 transition-colors font-mono select-text mx-0.5 border border-pink-500/30 bg-pink-500/10"
                  title={`Buscar ${inner} en este chat`}
                >
                  {inner}
                </Button>
              );
            }
            return (
              <strong key={`${idx}-${subIdx}`} className="font-semibold text-foreground">
                {inner}
              </strong>
            );
          }

          return <React.Fragment key={`${idx}-${subIdx}`}>{subPart}</React.Fragment>;
        })}
      </React.Fragment>
    );
  });
};
