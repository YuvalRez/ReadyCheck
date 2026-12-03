import Link from "next/link";
import { ChevronRight, Clock, Server, Users } from "lucide-react";

import { cn, timeAgo } from "@/lib/utils";
import {
  lobbyConfirmed,
  lobbyWaiting,
  type Lobby,
} from "@/lib/lobbies/types";

export function LobbyCard({
  guildId,
  lobby,
}: {
  guildId: string;
  lobby: Lobby;
}) {
  const confirmed = lobbyConfirmed(lobby);
  const waiting = lobbyWaiting(lobby);
  const host = lobby.hostId ? lobby.confirmed[lobby.hostId] : null;
  const closed = lobby.status === "closed";

  return (
    <Link
      href={`/guilds/${guildId}/lobbies/${lobby.id}`}
      className={cn(
        "group flex h-full flex-col gap-4 rounded-2xl border border-border bg-surface/70 p-5 transition-colors",
        closed
          ? "opacity-70 hover:border-border hover:bg-surface/70"
          : "hover:border-primary/50 hover:bg-surface",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate text-base font-medium tracking-tight">
              {lobby.gameName}
            </h3>
            {closed ? (
              <span className="rounded-lg border border-border bg-surface-2 px-2 py-0.5 text-[11px] uppercase tracking-wider text-muted">
                Closed
              </span>
            ) : null}
          </div>
          <p className="mt-0.5 truncate text-sm text-muted">
            {lobby.mode}
            {host ? ` · hosted by ${host.displayName}` : ""}
          </p>
        </div>

        <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
      </div>

      {lobby.note ? (
        <p className="line-clamp-2 text-sm text-muted">{lobby.note}</p>
      ) : null}

      <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted">
        <span className="inline-flex items-center gap-1.5">
          <Users className="h-3.5 w-3.5" />
          {confirmed.length}/{lobby.slotCount} confirmed
        </span>

        {waiting.length > 0 ? (
          <span className="inline-flex items-center gap-1.5 text-amber-300">
            {waiting.length} waiting
          </span>
        ) : null}

        {lobby.serverName ? (
          <span className="inline-flex max-w-full items-center gap-1.5">
            <Server className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{lobby.serverName}</span>
          </span>
        ) : null}

        <span className="inline-flex items-center gap-1.5">
          <Clock className="h-3.5 w-3.5" />
          {timeAgo(lobby.createdAt)}
        </span>
      </div>
    </Link>
  );
}

export function LobbyRow({
  guildId,
  lobby,
}: {
  guildId: string;
  lobby: Lobby;
}) {
  const confirmed = lobbyConfirmed(lobby);
  const waiting = lobbyWaiting(lobby);

  return (
    <Link
      href={`/guilds/${guildId}/lobbies/${lobby.id}`}
      className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-background/40 px-3.5 py-2.5 transition-colors hover:border-primary/50 hover:bg-surface-2"
    >
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">
          {lobby.gameName}
          <span className="ml-1.5 font-normal text-muted">{lobby.mode}</span>
        </p>
        <p className="truncate text-xs text-muted">
          {confirmed.length}/{lobby.slotCount} confirmed
          {waiting.length > 0 ? ` · ${waiting.length} waiting` : ""}
          {lobby.serverName ? ` · ${lobby.serverName}` : ""}
        </p>
      </div>

      <ChevronRight className="h-4 w-4 shrink-0 text-muted" />
    </Link>
  );
}
