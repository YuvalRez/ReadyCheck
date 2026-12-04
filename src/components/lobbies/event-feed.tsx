import {
  ArrowUp,
  Bell,
  Crown,
  LogIn,
  LogOut,
  Megaphone,
  ServerOff,
  UserMinus,
  X,
} from "lucide-react";

import { Spinner } from "@/components/ui/spinner";
import type { LobbyEvent, LobbyEventType } from "@/lib/lobbies/types";
import { timeAgo } from "@/lib/utils";

const ICONS: Record<LobbyEventType, React.ReactNode> = {
  joined: <LogIn className="h-3.5 w-3.5" />,
  left: <LogOut className="h-3.5 w-3.5" />,
  removed: <UserMinus className="h-3.5 w-3.5 text-danger" />,
  promoted: <ArrowUp className="h-3.5 w-3.5 text-accent" />,
  hostChanged: <Crown className="h-3.5 w-3.5 text-amber-300" />,
  closed: <X className="h-3.5 w-3.5" />,
  serverRemoved: <ServerOff className="h-3.5 w-3.5 text-danger" />,
  nudged: <Bell className="h-3.5 w-3.5 text-primary" />,
  notified: <Megaphone className="h-3.5 w-3.5 text-primary" />,
};

function describe(event: LobbyEvent) {
  switch (event.type) {
    case "joined":
      return event.detail === "waitlist"
        ? `${event.actorName} joined the waitlist`
        : `${event.actorName} joined`;
    case "left":
      return `${event.actorName} left`;
    case "removed":
      return `${event.targetName ?? "A player"} was removed from the guild`;
    case "promoted":
      return `${event.targetName ?? "A player"} moved up from the waitlist`;
    case "hostChanged":
      return `${event.targetName ?? "A player"} is now the host`;
    case "closed":
      return event.detail ? `Lobby closed — ${event.detail}` : "Lobby closed";
    case "serverRemoved":
      return event.detail
        ? `Discord link removed (${event.detail})`
        : "Discord link removed";
    case "nudged":
      return `${event.actorName} nudged ${event.targetName ?? "a player"}`;
    case "notified":
      return `${event.actorName} sent a room notification`;
    default:
      return "Lobby updated";
  }
}

export function EventFeed({
  events,
  loading,
  error,
}: {
  events: LobbyEvent[];
  loading: boolean;
  error: string | null;
}) {
  return (
    <section className="mt-6">
      <div>
        <h2 className="text-sm font-medium">Activity</h2>
        <p className="text-xs text-muted">
          Joins, leaves, promotions, nudges, and room notifications. No chat,
          no noise.
        </p>
      </div>

      {error ? (
        <p className="mt-3 rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-sm text-danger">
          {error}
        </p>
      ) : loading ? (
        <div className="mt-3 flex items-center gap-2 text-sm text-muted">
          <Spinner className="h-4 w-4" />
          Loading activity
        </div>
      ) : events.length === 0 ? (
        <p className="mt-3 rounded-2xl border border-dashed border-border bg-surface/40 px-5 py-6 text-sm text-muted">
          Nothing has happened yet.
        </p>
      ) : (
        <ol className="mt-3 divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface/50">
          {events.map((event) => (
            <li
              key={event.id}
              className="flex items-start justify-between gap-3 px-4 py-3"
            >
              <div className="flex min-w-0 items-start gap-2.5">
                <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-lg border border-border bg-surface-2 text-muted">
                  {ICONS[event.type]}
                </span>
                <p className="min-w-0 text-sm text-foreground/90">
                  {describe(event)}
                </p>
              </div>

              <span className="shrink-0 text-xs text-muted">
                {timeAgo(event.createdAt)}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
