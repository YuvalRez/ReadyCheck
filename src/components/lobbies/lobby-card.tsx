import Link from "next/link";
import {
  CalendarClock,
  ChevronRight,
  Clock,
  Server,
  Trash2,
  Users,
} from "lucide-react";

import { cn, formatDateTime, timeAgo } from "@/lib/utils";
import {
  lobbyConfirmed,
  lobbyWaiting,
  type Lobby,
} from "@/lib/lobbies/types";

export function LobbyCard({
  guildId,
  lobby,
  onDelete,
}: {
  guildId: string;
  lobby: Lobby;
  onDelete?: (lobby: Lobby) => void;
}) {
  const confirmed = lobbyConfirmed(lobby);
  const waiting = lobbyWaiting(lobby);
  const host = lobby.hostId ? lobby.confirmed[lobby.hostId] : null;
  const closed = lobby.status === "closed";

  return (
    <div className="relative h-full">
      <Link
        href={`/guilds/${guildId}/lobbies/${lobby.id}`}
        className={cn(
          "group flex h-full flex-col gap-4 rounded-2xl border border-border bg-surface/70 p-5 transition-colors",
          closed
            ? "opacity-70 hover:border-border hover:bg-surface/70"
            : "hover:border-primary/50 hover:bg-surface",
          onDelete && "pr-14",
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

          {onDelete ? null : (
            <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
          )}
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

          {lobby.startsAt ? (
            <span className="inline-flex items-center gap-1.5 text-accent">
              <CalendarClock className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{formatDateTime(lobby.startsAt)}</span>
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

      {onDelete ? (
        <button
          type="button"
          onClick={() => onDelete(lobby)}
          aria-label={`Delete ${lobby.gameName} lobby`}
          title="Delete lobby"
          className="absolute right-3 top-3 z-10 grid h-9 w-9 place-items-center rounded-xl border border-border bg-surface-2 text-muted transition-colors hover:border-danger/60 hover:bg-danger/10 hover:text-danger"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      ) : null}
    </div>
  );
}
