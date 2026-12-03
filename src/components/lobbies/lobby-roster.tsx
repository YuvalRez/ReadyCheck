"use client";

import { useEffect, useState } from "react";
import { Bell, Crown, Clock, Users } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  isNudgeOnCooldown,
  nudgeCooldownEndsAt,
  playerList,
  type Lobby,
  type LobbyNudge,
  type LobbyPlayer,
} from "@/lib/lobbies/types";
import { cn, initials, timeAgo } from "@/lib/utils";

function Avatar({ player }: { player: LobbyPlayer }) {
  if (player.photoURL) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- provider avatar, not an optimised asset
      <img
        src={player.photoURL}
        alt=""
        referrerPolicy="no-referrer"
        className="h-9 w-9 shrink-0 rounded-full border border-border object-cover"
      />
    );
  }

  return (
    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-border bg-surface-2 text-xs font-semibold text-muted">
      {initials(player.displayName)}
    </span>
  );
}

function useTicker(active: boolean) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!active) return;

    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [active]);

  return now;
}

function NudgeButton({
  player,
  nudge,
  pending,
  onNudge,
}: {
  player: LobbyPlayer;
  nudge: LobbyNudge | undefined;
  pending: boolean;
  onNudge: (player: LobbyPlayer) => void;
}) {
  const now = useTicker(isNudgeOnCooldown(nudge));
  const remaining = Math.max(
    0,
    Math.ceil((nudgeCooldownEndsAt(nudge) - now) / 1000),
  );
  const cooling = remaining > 0;

  return (
    <Button
      variant="ghost"
      size="sm"
      loading={pending}
      disabled={cooling}
      onClick={() => onNudge(player)}
      aria-label={
        cooling
          ? `Wait ${remaining}s before nudging ${player.displayName} again`
          : `Nudge ${player.displayName}`
      }
      title={cooling ? "Nudge cooldown" : "Send a come-to-Discord nudge"}
      className={cn("gap-1.5", !cooling && "text-primary hover:text-primary")}
    >
      {!pending ? <Bell className="h-3.5 w-3.5" /> : null}
      {cooling ? `${remaining}s` : "Nudge"}
    </Button>
  );
}

function RosterRow({
  player,
  slotIndex,
  isHost,
  isSelf,
  canNudge,
  nudge,
  nudgePending,
  onNudge,
}: {
  player: LobbyPlayer;
  slotIndex: number | null;
  isHost: boolean;
  isSelf: boolean;
  canNudge: boolean;
  nudge: LobbyNudge | undefined;
  nudgePending: boolean;
  onNudge: (player: LobbyPlayer) => void;
}) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
      <div className="flex min-w-0 items-center gap-3">
        {slotIndex !== null ? (
          <span className="w-5 shrink-0 text-center font-mono text-xs text-muted">
            {slotIndex + 1}
          </span>
        ) : (
          <span className="w-5 shrink-0" />
        )}

        <Avatar player={player} />

        <div className="min-w-0">
          <p className="flex items-center gap-1.5 truncate text-sm font-medium">
            {player.displayName}
            {isSelf ? (
              <span className="text-xs font-normal text-muted">you</span>
            ) : null}
            {isHost ? (
              <Crown className="h-3.5 w-3.5 text-amber-300" />
            ) : null}
          </p>
          <p className="flex items-center gap-1 text-xs text-muted">
            <Clock className="h-3 w-3" />
            joined {timeAgo(player.joinedAt)}
          </p>
        </div>
      </div>

      {canNudge ? (
        <NudgeButton
          player={player}
          nudge={nudge}
          pending={nudgePending}
          onNudge={onNudge}
        />
      ) : null}
    </li>
  );
}

export function LobbyRoster({
  lobby,
  currentUserId,
  canManage,
  nudges,
  nudgePending,
  onNudge,
}: {
  lobby: Lobby;
  currentUserId: string | undefined;
  canManage: boolean;
  nudges: Record<string, LobbyNudge>;
  nudgePending: string | null;
  onNudge: (player: LobbyPlayer) => void;
}) {
  const confirmed = playerList(lobby.confirmed);
  const waiting = playerList(lobby.waiting);
  const open = lobby.status === "open";
  const canNudge = canManage && open;

  return (
    <div className="space-y-5">
      <section>
        <div className="flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-1.5 text-sm font-medium">
            <Users className="h-4 w-4 text-muted" />
            Confirmed
            <span className="font-normal text-muted">
              {confirmed.length}/{lobby.slotCount}
            </span>
          </h2>
        </div>

        {confirmed.length === 0 ? (
          <p className="mt-3 rounded-2xl border border-dashed border-border bg-surface/40 px-5 py-6 text-sm text-muted">
            Nobody is confirmed right now.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface/50">
            {confirmed.map((player, index) => (
              <RosterRow
                key={player.id}
                player={player}
                slotIndex={index}
                isHost={player.id === lobby.hostId}
                isSelf={player.id === currentUserId}
                canNudge={canNudge && player.id !== currentUserId}
                nudge={nudges[player.id]}
                nudgePending={nudgePending === player.id}
                onNudge={onNudge}
              />
            ))}
          </ul>
        )}
      </section>

      {waiting.length > 0 ? (
        <section>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-medium">
              Waitlist
              <span className="ml-2 font-normal text-muted">
                {waiting.length}
              </span>
            </h2>
            {open ? (
              <span className="text-xs text-muted">
                Oldest moves up when a slot frees.
              </span>
            ) : null}
          </div>

          <ul className="mt-3 divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface/50">
            {waiting.map((player, index) => (
              <RosterRow
                key={player.id}
                player={player}
                slotIndex={index + 1}
                isHost={false}
                isSelf={player.id === currentUserId}
                canNudge={false}
                nudge={undefined}
                nudgePending={false}
                onNudge={onNudge}
              />
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
