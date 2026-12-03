"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Swords, Trash2 } from "lucide-react";

import { GuildTabs } from "@/components/guilds/guild-tabs";
import { CreateLobbyForm } from "@/components/lobbies/create-lobby-form";
import { LobbyCard } from "@/components/lobbies/lobby-card";
import { useAuth } from "@/components/providers/auth-provider";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { RulesNotice } from "@/components/ui/rules-notice";
import { Spinner } from "@/components/ui/spinner";
import { useGuildMembers } from "@/lib/guilds/hooks";
import { isGuildAdmin } from "@/lib/guilds/types";
import { LobbyError, closeLobby } from "@/lib/lobbies/api";
import { useGuildLobbies } from "@/lib/lobbies/hooks";
import type { Lobby } from "@/lib/lobbies/types";

export function LobbiesView({
  guildId,
  initialCreating = false,
}: {
  guildId: string;
  initialCreating?: boolean;
}) {
  const router = useRouter();
  const { user } = useAuth();
  const { lobbies, loading, error } = useGuildLobbies(guildId);
  const { members } = useGuildMembers(guildId);
  const [creating, setCreating] = useState(initialCreating);
  const [pendingDelete, setPendingDelete] = useState<Lobby | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const me = members.find((member) => member.id === user?.uid) ?? null;
  const canDelete = isGuildAdmin(me?.role);
  const open = lobbies.filter((lobby) => lobby.status === "open");
  const closed = lobbies.filter((lobby) => lobby.status === "closed");

  function requestDelete(lobby: Lobby) {
    setDeleteError(null);
    setPendingDelete(lobby);
  }

  async function handleDelete() {
    if (!pendingDelete) return;

    setDeleteError(null);
    setDeleting(true);

    try {
      await closeLobby(guildId, pendingDelete.id);
      setPendingDelete(null);
    } catch (deleteFailure) {
      setDeleteError(
        deleteFailure instanceof LobbyError
          ? deleteFailure.message
          : "Could not delete that lobby.",
      );
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Lobbies</h1>
          <p className="mt-1.5 max-w-xl text-sm text-muted">
            Open a lobby, pick the game, and let the guild fill the squad.
          </p>
        </div>

        {!error ? (
          <Button onClick={() => setCreating(true)}>
            <Plus className="h-4 w-4" />
            New lobby
          </Button>
        ) : null}
      </header>

      <GuildTabs guildId={guildId} className="mt-5" />

      {error ? (
        <div className="mt-8">
          <RulesNotice feature="the lobbies" />
        </div>
      ) : loading ? (
        <div className="mt-10 flex items-center justify-center gap-3 rounded-2xl border border-border bg-surface/40 px-6 py-14 text-sm text-muted">
          <Spinner className="h-4 w-4 text-primary" />
          Loading lobbies
        </div>
      ) : open.length === 0 ? (
        <div className="mt-10 flex flex-col items-center rounded-2xl border border-dashed border-border bg-surface/40 px-6 py-14 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-2xl border border-border bg-surface text-muted">
            <Swords className="h-5 w-5" />
          </span>
          <h2 className="mt-4 text-lg font-medium">No open lobbies</h2>
          <p className="mt-1 max-w-sm text-sm text-muted">
            Be the first to call it. Any guild member can host a lobby and the
            waitlist takes care of the overflow.
          </p>
          <Button className="mt-6" onClick={() => setCreating(true)}>
            <Plus className="h-4 w-4" />
            Open a lobby
          </Button>
        </div>
      ) : (
        <ul className="mt-8 grid gap-3 sm:grid-cols-2">
          {open.map((lobby) => (
            <li key={lobby.id}>
              <LobbyCard
                guildId={guildId}
                lobby={lobby}
                onDelete={canDelete ? requestDelete : undefined}
              />
            </li>
          ))}
        </ul>
      )}

      {closed.length > 0 ? (
        <details className="mt-8 rounded-2xl border border-border bg-surface/40 p-4">
          <summary className="cursor-pointer text-sm font-medium text-muted">
            Closed lobbies ({closed.length})
          </summary>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            {closed.map((lobby) => (
              <li key={lobby.id}>
                <LobbyCard
                  guildId={guildId}
                  lobby={lobby}
                  onDelete={canDelete ? requestDelete : undefined}
                />
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      <Dialog
        open={creating}
        onClose={() => setCreating(false)}
        title="Open a lobby"
        description="Pick the game and squad size. Extra players join the waitlist automatically."
      >
        <CreateLobbyForm
          guildId={guildId}
          onCreated={(lobbyId) => {
            setCreating(false);
            router.push(`/guilds/${guildId}/lobbies/${lobbyId}`);
          }}
        />
      </Dialog>

      <Dialog
        open={pendingDelete !== null}
        onClose={() => {
          if (deleting) return;
          setPendingDelete(null);
          setDeleteError(null);
        }}
        title="Delete this lobby?"
        description={
          pendingDelete
            ? `${pendingDelete.gameName} · ${pendingDelete.mode}. This removes the lobby for everyone and cannot be undone.`
            : undefined
        }
      >
        {deleteError ? (
          <p
            role="alert"
            className="mb-4 rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-sm text-danger"
          >
            {deleteError}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button
            variant="ghost"
            disabled={deleting}
            onClick={() => {
              setPendingDelete(null);
              setDeleteError(null);
            }}
          >
            Cancel
          </Button>
          <Button
            variant="danger"
            loading={deleting}
            onClick={() => void handleDelete()}
          >
            <Trash2 className="h-4 w-4" />
            Delete lobby
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
