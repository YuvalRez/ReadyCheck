"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ExternalLink,
  LogIn,
  LogOut,
  Server,
  X,
} from "lucide-react";

import { EventFeed } from "@/components/lobbies/event-feed";
import { LobbyRoster } from "@/components/lobbies/lobby-roster";
import { LobbyStartTime } from "@/components/lobbies/lobby-start-time";
import { RoomNoticeButton } from "@/components/lobbies/room-notice-button";
import { useAuth } from "@/components/providers/auth-provider";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { RulesNotice } from "@/components/ui/rules-notice";
import { Spinner } from "@/components/ui/spinner";
import { useGuild, useGuildMembers } from "@/lib/guilds/hooks";
import { isGuildAdmin } from "@/lib/guilds/types";
import {
  LobbyError,
  closeLobby,
  joinLobby,
  leaveLobby,
  notifyRoom,
  nudgePlayer,
} from "@/lib/lobbies/api";
import {
  useGuildLobby,
  useLobbyEvents,
  useLobbyNudges,
  useLobbyRoomNotice,
} from "@/lib/lobbies/hooks";
import {
  isLobbyFull,
  isLobbyPlayer,
  type LobbyPlayer,
} from "@/lib/lobbies/types";
import { timeAgo } from "@/lib/utils";

export function LobbyView({
  guildId,
  lobbyId,
}: {
  guildId: string;
  lobbyId: string;
}) {
  const router = useRouter();
  const { user } = useAuth();
  const { lobby, loading, error } = useGuildLobby(guildId, lobbyId);
  const { events, loading: eventsLoading, error: eventsError } = useLobbyEvents(
    guildId,
    lobbyId,
  );
  const nudges = useLobbyNudges(guildId, lobbyId);
  const roomNotice = useLobbyRoomNotice(guildId, lobbyId);
  const { members } = useGuildMembers(guildId);
  const { guild } = useGuild(guildId);

  const [busy, setBusy] = useState<string | null>(null);
  const [nudgePending, setNudgePending] = useState<string | null>(null);
  const [noticePending, setNoticePending] = useState(false);
  const [confirmAction, setConfirmAction] = useState<"leave" | "close" | null>(
    null,
  );
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const me = members.find((member) => member.id === user?.uid) ?? null;
  const isAdmin = isGuildAdmin(me?.role);
  const isHost = Boolean(user && lobby?.hostId === user.uid);
  const canManage = isAdmin || isHost;

  async function handleJoin() {
    if (!user || !lobby) return;

    setActionError(null);
    setNotice(null);
    setBusy("join");

    try {
      const result = await joinLobby(user, guildId, lobbyId);
      setNotice(
        result.state === "waiting"
          ? "The lobby is full, so you joined the waitlist. You'll move up automatically when a slot frees."
          : "You're in. See you in the lobby.",
      );
    } catch (joinError) {
      setActionError(
        joinError instanceof LobbyError
          ? joinError.message
          : "Could not join that lobby.",
      );
    } finally {
      setBusy(null);
    }
  }

  function requestLeave() {
    if (!user || !lobby) return;

    if (lobby.hostId === user.uid) {
      setConfirmAction("leave");
      return;
    }

    void handleLeave();
  }

  async function handleLeave() {
    if (!user || !lobby) return;

    setActionError(null);
    setNotice(null);
    setBusy("leave");

    try {
      const result = await leaveLobby(user, guildId, lobbyId);

      if (result.deleted) {
        router.push(`/guilds/${guildId}/lobbies`);
      }
    } catch (leaveError) {
      setActionError(
        leaveError instanceof LobbyError
          ? leaveError.message
          : "Could not leave that lobby.",
      );
    } finally {
      setBusy(null);
    }
  }

  function requestClose() {
    setConfirmAction("close");
  }

  async function handleClose() {
    if (!user || !lobby) return;

    setActionError(null);
    setNotice(null);
    setBusy("close");

    try {
      await closeLobby(guildId, lobbyId);
      router.push(`/guilds/${guildId}/lobbies`);
    } catch (closeError) {
      setActionError(
        closeError instanceof LobbyError
          ? closeError.message
          : "Could not close that lobby.",
      );
    } finally {
      setBusy(null);
    }
  }

  async function handleNotifyRoom() {
    if (!user || !lobby) return;

    setActionError(null);
    setNotice(null);
    setNoticePending(true);

    try {
      const delivered = await notifyRoom(user, guildId, lobbyId);

      if (delivered) {
        setNotice("Notification sent to the guild.");
      } else {
        setActionError(
          "Room notice recorded, but push delivery failed. Check the push setup.",
        );
      }
    } catch (notifyError) {
      setActionError(
        notifyError instanceof LobbyError
          ? notifyError.message
          : "Could not notify the room.",
      );
    } finally {
      setNoticePending(false);
    }
  }

  async function handleConfirm() {
    if (confirmAction === "leave") {
      await handleLeave();
    } else if (confirmAction === "close") {
      await handleClose();
    }

    setConfirmAction(null);
  }

  async function handleNudge(player: LobbyPlayer) {
    if (!user || !lobby) return;

    setActionError(null);
    setNotice(null);
    setNudgePending(player.id);

    try {
      const delivered = await nudgePlayer(user, guildId, lobbyId, player);

      if (delivered) {
        setNotice(`Nudged ${player.displayName} to come to Discord.`);
      } else {
        setActionError(
          `Nudge recorded for ${player.displayName}, but push delivery failed. Check the push setup.`,
        );
      }
    } catch (nudgeError) {
      setActionError(
        nudgeError instanceof LobbyError
          ? nudgeError.message
          : "Could not nudge that player.",
      );
    } finally {
      setNudgePending(null);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto flex w-full max-w-4xl items-center justify-center gap-3 px-4 py-24 text-sm text-muted">
        <Spinner className="h-4 w-4 text-primary" />
        Loading lobby
      </div>
    );
  }

  if (error || !lobby) {
    return (
      <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
        <Link
          href={`/guilds/${guildId}/lobbies`}
          className="inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          All lobbies
        </Link>

        <div className="mt-6">
          {error ? (
            <RulesNotice feature="this lobby" />
          ) : (
            <div className="rounded-2xl border border-border bg-surface/60 p-8 text-center">
              <h1 className="text-lg font-medium">This lobby is gone</h1>
              <p className="mt-1 text-sm text-muted">
                It may have been removed, or the link is out of date.
              </p>
              <Button className="mt-6" onClick={() => router.push(`/guilds/${guildId}/lobbies`)}>
                Back to lobbies
              </Button>
            </div>
          )}
        </div>
      </div>
    );
  }

  const joined = isLobbyPlayer(lobby, user?.uid);
  const inConfirmed = Boolean(user && lobby.confirmed[user.uid]);
  const full = isLobbyFull(lobby);
  const open = lobby.status === "open";
  const host = lobby.hostId ? lobby.confirmed[lobby.hostId] : null;
  const confirmedCount = Object.keys(lobby.confirmed).length;
  const confirmCopy =
    confirmAction === "close"
      ? {
          title: "Close and delete this lobby?",
          description:
            "This removes the lobby and its activity for everyone. It cannot be undone.",
          label: "Delete lobby",
        }
      : confirmedCount <= 1
        ? {
            title: "Leave and delete this lobby?",
            description:
              "You're the last confirmed player. Leaving removes this lobby for everyone.",
            label: "Leave and delete",
          }
        : {
            title: "Pass host and leave?",
            description:
              "Host will move to the longest-waiting confirmed player, and the lobby stays open.",
            label: "Pass host and leave",
          };

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
      <Link
        href={`/guilds/${guildId}/lobbies`}
        className="inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        All lobbies
      </Link>

      <header className="mt-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-3xl font-semibold tracking-tight">
                {lobby.gameName}
              </h1>
              <span className="rounded-lg border border-border bg-surface-2 px-2 py-0.5 text-xs text-muted">
                {lobby.mode}
              </span>
              {open ? null : (
                <span className="rounded-lg border border-border bg-surface-2 px-2 py-0.5 text-[11px] uppercase tracking-wider text-muted">
                  Closed
                </span>
              )}
            </div>

            <p className="mt-1.5 text-sm text-muted">
              {host ? `Hosted by ${host.displayName}` : "No host"}
              {" · "}
              opened {timeAgo(lobby.createdAt)}
              {" · "}
              {Object.keys(lobby.confirmed).length}/{lobby.slotCount} confirmed
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {user && open ? (
              joined ? (
                <Button
                  variant="secondary"
                  onClick={requestLeave}
                  loading={busy === "leave"}
                >
                  <LogOut className="h-4 w-4" />
                  {inConfirmed ? "Leave lobby" : "Leave waitlist"}
                </Button>
              ) : (
                <Button onClick={handleJoin} loading={busy === "join"}>
                  <LogIn className="h-4 w-4" />
                  {full ? "Join waitlist" : "Join lobby"}
                </Button>
              )
            ) : null}

            {open && canManage ? (
              <RoomNoticeButton
                notice={roomNotice}
                cooldownSeconds={guild?.noticeCooldownSeconds ?? 120}
                pending={noticePending}
                onNotify={handleNotifyRoom}
              />
            ) : null}

            {open && canManage ? (
              <Button
                variant="ghost"
                onClick={requestClose}
                loading={busy === "close"}
                className="text-danger hover:bg-danger/10 hover:text-danger"
              >
                <X className="h-4 w-4" />
                Close lobby
              </Button>
            ) : null}
          </div>
        </div>
      </header>

      {actionError ? (
        <p
          role="alert"
          className="mt-5 rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-sm text-danger"
        >
          {actionError}
        </p>
      ) : null}

      {notice ? (
        <p
          role="status"
          className="mt-5 rounded-xl border border-accent/30 bg-accent/10 px-3.5 py-2.5 text-sm text-accent"
        >
          {notice}
        </p>
      ) : null}

      {!open ? (
        <p className="mt-5 rounded-xl border border-border bg-surface-2/60 px-3.5 py-2.5 text-sm text-muted">
          This lobby is closed. The roster and activity stay visible for
          reference.
        </p>
      ) : null}

      {lobby.note ? (
        <p className="mt-5 whitespace-pre-line rounded-2xl border border-border bg-surface/60 px-5 py-4 text-sm text-foreground/90">
          {lobby.note}
        </p>
      ) : null}

      <LobbyStartTime guildId={guildId} lobby={lobby} canManage={canManage} />

      {lobby.serverName && lobby.serverInviteUrl ? (
        <a
          href={lobby.serverInviteUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface/60 px-5 py-4 transition-colors hover:border-primary/50 hover:bg-surface"
        >
          <span className="flex min-w-0 items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-border bg-surface-2 text-muted">
              <Server className="h-4 w-4" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium">
                {lobby.serverName}
              </span>
              <span className="block text-xs text-muted">
                Meet up on this Discord server
              </span>
            </span>
          </span>

          <span className="inline-flex items-center gap-1.5 text-sm text-primary">
            Join Discord
            <ExternalLink className="h-4 w-4" />
          </span>
        </a>
      ) : null}

      <div className="mt-6">
        <LobbyRoster
          lobby={lobby}
          currentUserId={user?.uid}
          canManage={canManage}
          nudges={nudges}
          nudgePending={nudgePending}
          onNudge={handleNudge}
        />
      </div>

      <EventFeed
        events={events}
        loading={eventsLoading}
        error={eventsError}
      />

      <Dialog
        open={confirmAction !== null}
        onClose={() => {
          if (busy) return;
          setConfirmAction(null);
        }}
        title={confirmCopy.title}
        description={confirmCopy.description}
      >
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button
            variant="ghost"
            disabled={Boolean(busy)}
            onClick={() => setConfirmAction(null)}
          >
            Cancel
          </Button>
          <Button
            variant="danger"
            loading={busy === "leave" || busy === "close"}
            onClick={() => void handleConfirm()}
          >
            {confirmCopy.label}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
