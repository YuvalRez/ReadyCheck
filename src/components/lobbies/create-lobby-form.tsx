"use client";

import { useState } from "react";

import { useAuth } from "@/components/providers/auth-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  LobbyError,
  createGuildGame,
  createLobby,
} from "@/lib/lobbies/api";
import { useGuildServers } from "@/lib/guilds/hooks";
import { GAME_CATALOG } from "@/lib/lobbies/games";
import { useGuildGames } from "@/lib/lobbies/hooks";
import {
  MAX_LOBBY_SLOTS,
  MIN_LOBBY_SLOTS,
} from "@/lib/lobbies/types";
import {
  createLobbySchema,
  customGameNameSchema,
} from "@/lib/validation/lobby";

const CUSTOM_GAME = "__custom__";
const SLOT_OPTIONS = Array.from(
  { length: MAX_LOBBY_SLOTS - MIN_LOBBY_SLOTS + 1 },
  (_, index) => MIN_LOBBY_SLOTS + index,
);

type FieldErrors = {
  game?: string;
  customGame?: string;
  mode?: string;
  note?: string;
  slotCount?: string;
};

export function CreateLobbyForm({
  guildId,
  onCreated,
}: {
  guildId: string;
  onCreated?: (lobbyId: string) => void;
}) {
  const { user } = useAuth();
  const { games } = useGuildGames(guildId);
  const { servers, loading: serversLoading } = useGuildServers(guildId);

  const [gameSelection, setGameSelection] = useState(
    GAME_CATALOG[0]?.id ?? CUSTOM_GAME,
  );
  const [customGame, setCustomGame] = useState("");
  const [mode, setMode] = useState("");
  const [note, setNote] = useState("");
  const [slotCount, setSlotCount] = useState("5");
  const [serverId, setServerId] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const liveServers = servers.filter((server) => server.status === "live");

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});

    if (!user) {
      setFormError("You need to be signed in.");
      return;
    }

    const isCustom = gameSelection === CUSTOM_GAME;
    let gameId = gameSelection;
    let gameName = "";

    if (isCustom) {
      const parsedName = customGameNameSchema.safeParse(customGame);

      if (!parsedName.success) {
        setFieldErrors({ customGame: parsedName.error.issues[0]?.message });
        return;
      }

      gameName = parsedName.data;
    } else {
      const catalogGame = GAME_CATALOG.find((game) => game.id === gameSelection);
      const guildGame = games.find((game) => game.id === gameSelection);

      gameName = catalogGame?.name ?? guildGame?.name ?? "";
      gameId = catalogGame?.id ?? guildGame?.id ?? gameSelection;
    }

    const parsed = createLobbySchema.safeParse({
      gameId,
      gameName,
      mode,
      note,
      slotCount,
      serverId: serverId || null,
    });

    if (!parsed.success) {
      const errors: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if ((key === "mode" || key === "note" || key === "slotCount") && !errors[key]) {
          errors[key] = issue.message;
        }
      }
      setFieldErrors(errors);
      return;
    }

    setPending(true);

    try {
      let finalGameId = parsed.data.gameId;
      let finalGameName = parsed.data.gameName;

      if (isCustom) {
        const created = await createGuildGame(user, guildId, gameName);
        finalGameId = created.id;
        finalGameName = created.name;
      }

      const lobbyId = await createLobby(user, guildId, {
        ...parsed.data,
        gameId: finalGameId,
        gameName: finalGameName,
      });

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

  return (
    <form className="space-y-4" onSubmit={handleSubmit} noValidate>
      <Select
        label="Game"
        name="game"
        value={gameSelection}
        error={fieldErrors.game}
        onChange={(event) => {
          setGameSelection(event.target.value);
          setFieldErrors((current) => ({ ...current, game: undefined }));
        }}
      >
        <optgroup label="Popular games">
          {GAME_CATALOG.map((game) => (
            <option key={game.id} value={game.id}>
              {game.name}
            </option>
          ))}
        </optgroup>

        {games.length > 0 ? (
          <optgroup label="Custom to this guild">
            {games.map((game) => (
              <option key={game.id} value={game.id}>
                {game.name}
              </option>
            ))}
          </optgroup>
        ) : null}

        <option value={CUSTOM_GAME}>Add a custom game…</option>
      </Select>

      {gameSelection === CUSTOM_GAME ? (
        <Input
          label="Custom game name"
          name="customGame"
          placeholder="e.g. Project Zomboid"
          maxLength={48}
          autoFocus
          value={customGame}
          error={fieldErrors.customGame}
          hint="Saved for everyone in this guild."
          onChange={(event) => {
            setCustomGame(event.target.value);
            setFieldErrors((current) => ({
              ...current,
              customGame: undefined,
            }));
          }}
        />
      ) : null}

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

      <Select
        label="Squad size"
        name="slotCount"
        value={slotCount}
        error={fieldErrors.slotCount}
        hint="Confirmed players. Everyone else joins the waitlist."
        onChange={(event) => {
          setSlotCount(event.target.value);
          setFieldErrors((current) => ({ ...current, slotCount: undefined }));
        }}
      >
        {SLOT_OPTIONS.map((count) => (
          <option key={count} value={count}>
            {count} players
          </option>
        ))}
      </Select>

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
        placeholder="Start time, rank, comms, anything useful."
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
    </form>
  );
}
