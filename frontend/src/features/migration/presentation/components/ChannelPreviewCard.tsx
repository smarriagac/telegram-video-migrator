import React from "react";
import { ChatAvatar } from "@/shared/components/ui/chat-avatar";
import { Badge } from "@/shared/components/ui/badge";
import type { Channel } from "../../domain/types";

export const ChannelPreview: React.FC<{ channel: Channel; showPermission?: boolean }> = ({ channel, showPermission }) => (
  <div className="flex items-center gap-3 rounded-lg border border-border/70 bg-secondary/40 p-3">
    <ChatAvatar
      id={channel.id}
      title={channel.title}
      accountId={channel.account_id}
      className="h-12 w-12 shrink-0 rounded-lg"
    />
    <div className="min-w-0 flex-1 space-y-1">
      <span className="block truncate text-sm font-semibold text-foreground">{channel.title}</span>
      <span className="block truncate font-mono text-[11px] text-muted-foreground">
        {channel.username ? `@${channel.username}` : `ID: ${channel.id}`}
      </span>
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge variant="outline" className="font-mono text-[11px]">
          {channel.type === "channel" ? "Canal" : "Grupo"}
        </Badge>
        {channel.account_name && (
          <Badge variant="secondary" className="font-mono text-[11px]">
            {channel.account_name}
          </Badge>
        )}
        {showPermission &&
          (channel.can_post ? (
            <Badge variant="admin" className="font-mono text-[11px]">
              Permiso OK
            </Badge>
          ) : (
            <Badge variant="destructive" className="font-mono text-[11px]">
              Solo lectura
            </Badge>
          ))}
      </div>
    </div>
  </div>
);
