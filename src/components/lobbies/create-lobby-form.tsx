"use client";

import { useState } from "react";
import Link from "next/link";
import { Swords } from "lucide-react";

import { useAuth } from "@/components/providers/auth-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { RulesNotice } from "@/components/ui/rules-notice";
import { Select } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { useGuildServers } from "@/lib/guilds/hooks";
import { LobbyError, createLobby } from "@/lib/lobbies/api";
import { useGuildGames } from "@/lib/lobbies/hooks";
import { MAX_LOBBY_SLOTS, MIN_LOBBY_SLOTS } from "@/lib/lobbies/types";
import { createLobbySchema } from "@/lib/validation/lobby";

type FieldErrors = {
  mode?: string;
  note?: string;
  slotCount?: string;
  startsAt?: string;
};

export function CreateLobbyForm({
  guildId,
  onCreated,
}: {
  guildId: string;
  onCreated?: (lobbyId: string) => void;
}) {
  const { user } = useAuth();
  const { games, loading: gamesLoading, error: gamesError } =
    useGuildGames(guildId);
  const { servers, loading: serversLoading } = useGuildServers(guildId);

  const [gameId, setGameId] = useState<string | null>(null);
  const [mode, setMode] = useState("");
  const [note, setNote] = useState("");
  const [slotCount, setSlotCount] = useState("5");
  const [serverId, setServerId] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  // Default to the first game and fall back if the selected one disappears.
  const selectedGameId =
    gameId && games.some((game) => game.id === gameId)
      ? gameId
      : (games[0]?.id ?? "");
  const liveServers = servers.filter((server) => server.status === "live");

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});

    if (!user) {
      setFormError("You need to be signed in.");
      return;
    }

    const game = games.find((entry) => entry.id === selectedGameId);

    if (!game) {
      setFormError("Pick a game first.");
      return;
    }

    const parsed = createLobbySchema.safeParse({
      gameId: game.id,
      gameName: game.name,
      mode,
      note,
      slotCount,
      serverId: serverId || null,
      startsAt: startsAt || null,
    });

    if (!parsed.success) {
      const errors: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (
          (key === "mode" ||
            key === "note" ||
            key === "slotCount" ||
            key === "startsAt") &&
          !errors[key]
        ) {
          errors[key] = issue.message;
        }
      }
      setFieldErrors(errors);
      return;
    }

    setPending(true);

    try {
      const lobbyId = await createLobby(user, guildId, parsed.data);
      onCreated?.(lobbyId);
    } catch (error) {
      setFormError(
        error instanceof LobbyError
          ? error.message
          : "Could not open the lobby. Please try again.",
      );
    } finally {
      setPending(false);
    }
  }

  if (gamesError) {
    return <RulesNotice feature="this guild's games" />;
  }

  if (gamesLoading) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted">
        <Spinner className="h-4 w-4" />
        Loading games
      </div>
    );
  }

  if (games.length === 0) {
    return (
      <div className="flex flex-col items-center rounded-2xl border border-dashed border-border bg-surface/40 px-5 py-8 text-center">
        <span className="grid h-11 w-11 place-items-center rounded-xl border border-border bg-surface text-muted">
          <Swords className="h-5 w-5" />
        </span>
        <h3 className="mt-3 text-sm font-medium">No games configured yet</h3>
        <p className="mt-1 max-w-sm text-sm text-muted">
          An owner or admin can add games from this guild&apos;s Settings tab.
          Once a game is listed, any member can host a lobby for it.
        </p>
        <Link
          href={`/guilds/${guildId}/settings`}
          className="mt-4 text-sm text-primary transition-colors hover:text-primary-hover"
        >
          Open guild settings
        </Link>
      </div>
    );
  }

  return (
    <form className="space-y-4" onSubmit={handleSubmit} noValidate>
      <Select
        label="Game"
        name="game"
        value={selectedGameId}
        onChange={(event) => setGameId(event.target.value)}
      >
        {games.map((game) => (
          <option key={game.id} value={game.id}>
            {game.name}
          </option>
        ))}
      </Select>

      <Input
        label="Mode"
        name="mode"
        placeholder="Ranked, Casual, Custom…"
        maxLength={32}
        value={mode}
        error={fieldErrors.mode}
        onChange={(event) => {
          setMode(event.target.value);
          setFieldErrors((current) => ({ ...current, mode: undefined }));
        }}
      />

      <Input
        label="Squad size"
        name="slotCount"
        type="number"
        inputMode="numeric"
        min={MIN_LOBBY_SLOTS}
        max={MAX_LOBBY_SLOTS}
        step={1}
        value={slotCount}
        error={fieldErrors.slotCount}
        hint={`Between ${MIN_LOBBY_SLOTS} and ${MAX_LOBBY_SLOTS} players. Everyone else joins the waitlist.`}
        onChange={(event) => {
          setSlotCount(event.target.value);
          setFieldErrors((current) => ({ ...current, slotCount: undefined }));
        }}
      />

      <Input
        label="Starts at (optional)"
        name="startsAt"
        type="datetime-local"
        value={startsAt}
        error={fieldErrors.startsAt}
        hint="You can change this later from the lobby."
        onChange={(event) => {
          setStartsAt(event.target.value);
          setFieldErrors((current) => ({ ...current, startsAt: undefined }));
        }}
      />

      {liveServers.length > 0 ? (
        <Select
          label="Discord server (optional)"
          name="serverId"
          value={serverId}
          hint="Shown to everyone so they know where to meet."
          onChange={(event) => setServerId(event.target.value)}
        >
          <option value="">No server</option>
          {liveServers.map((server) => (
            <option key={server.id} value={server.id}>
              {server.name}
            </option>
          ))}
        </Select>
      ) : serversLoading ? (
        <p className="text-xs text-muted">Loading Discord servers…</p>
      ) : null}

      <Textarea
        label="Note (optional)"
        name="note"
        placeholder="Rank, comms, loadout, anything useful."
        rows={3}
        maxLength={200}
        value={note}
        error={fieldErrors.note}
        hint="Up to 200 characters."
        onChange={(event) => {
          setNote(event.target.value);
          setFieldErrors((current) => ({ ...current, note: undefined }));
        }}
      />

      {formError ? (
        <p
          role="alert"
          className="rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-sm text-danger"
        >
          {formError}
        </p>
      ) : null}

      <Button type="submit" className="w-full" loading={pending}>
        Open lobby
      </Button>

      <p className="text-center text-xs text-muted">
        Everyone else in the guild gets a notification that the lobby is open.
      </p>
    </form>
  );
}
