"use client";

import { useState } from "react";
import { Gamepad2, Plus, Trash2 } from "lucide-react";

import { useAuth } from "@/components/providers/auth-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { RulesNotice } from "@/components/ui/rules-notice";
import { Spinner } from "@/components/ui/spinner";
import {
  LobbyError,
  createGuildGame,
  deleteGuildGame,
} from "@/lib/lobbies/api";
import { useGuildGames } from "@/lib/lobbies/hooks";
import { customGameNameSchema } from "@/lib/validation/lobby";

export function GuildGames({ guildId }: { guildId: string }) {
  const { user } = useAuth();
  const { games, loading, error } = useGuildGames(guildId);

  const [name, setName] = useState("");
  const [fieldError, setFieldError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);

  async function handleAdd(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setFieldError(undefined);

    if (!user) {
      setFormError("You need to be signed in.");
      return;
    }

    const parsed = customGameNameSchema.safeParse(name);

    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message);
      return;
    }

    if (
      games.some(
        (game) => game.name.toLowerCase() === parsed.data.toLowerCase(),
      )
    ) {
      setFieldError("That game is already listed.");
      return;
    }

    setPending(true);

    try {
      await createGuildGame(user, guildId, parsed.data);
      setName("");
    } catch (error) {
      setFormError(
        error instanceof LobbyError
          ? error.message
          : "Could not add that game. Please try again.",
      );
    } finally {
      setPending(false);
    }
  }

  async function handleRemove(gameId: string, gameName: string) {
    if (
      !window.confirm(
        `Remove ${gameName} from this guild's games? Lobbies that already use it keep the name.`,
      )
    ) {
      return;
    }

    setActionError(null);
    setRemoving(gameId);

    try {
      await deleteGuildGame(guildId, gameId);
    } catch (removeError) {
      setActionError(
        removeError instanceof LobbyError
          ? removeError.message
          : "Could not remove that game. Please try again.",
      );
    } finally {
      setRemoving(null);
    }
  }

  return (
    <section className="mt-6">
      <div>
        <h2 className="text-sm font-medium">
          Games
          {games.length > 0 ? (
            <span className="ml-2 text-muted">{games.length}</span>
          ) : null}
        </h2>
        <p className="text-xs text-muted">
          Lobby hosts pick from this list. Only owners and admins can change it.
        </p>
      </div>

      {actionError ? (
        <p
          role="alert"
          className="mt-3 rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-sm text-danger"
        >
          {actionError}
        </p>
      ) : null}

      {error ? (
        <div className="mt-3">
          <RulesNotice feature="this guild's games" />
        </div>
      ) : loading ? (
        <div className="mt-3 flex items-center gap-2 text-sm text-muted">
          <Spinner className="h-4 w-4" />
          Loading games
        </div>
      ) : (
        <>
          {games.length === 0 ? (
            <div className="mt-3 flex items-center gap-3 rounded-2xl border border-dashed border-border bg-surface/40 px-5 py-6 text-sm text-muted">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-border bg-surface text-muted">
                <Gamepad2 className="h-4 w-4" />
              </span>
              No games yet. Add the first one so members can open lobbies.
            </div>
          ) : (
            <ul className="mt-3 divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface/50">
              {games.map((game) => (
                <li
                  key={game.id}
                  className="flex items-center justify-between gap-3 px-4 py-3"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-border bg-surface-2 text-muted">
                      <Gamepad2 className="h-4 w-4" />
                    </span>
                    <span className="truncate text-sm font-medium">
                      {game.name}
                    </span>
                  </span>

                  <Button
                    variant="ghost"
                    size="sm"
                    loading={removing === game.id}
                    onClick={() => handleRemove(game.id, game.name)}
                    className="text-danger hover:bg-danger/10 hover:text-danger"
                    aria-label={`Remove ${game.name}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </li>
              ))}
            </ul>
          )}

          <form
            className="mt-3 flex flex-wrap items-end gap-2"
            onSubmit={handleAdd}
            noValidate
          >
            <div className="min-w-0 flex-1">
              <Input
                label="Add a game"
                name="gameName"
                placeholder="e.g. Project Zomboid"
                maxLength={48}
                value={name}
                error={fieldError}
                onChange={(event) => {
                  setName(event.target.value);
                  setFieldError(undefined);
                }}
              />
            </div>

            <Button type="submit" loading={pending}>
              <Plus className="h-4 w-4" />
              Add game
            </Button>
          </form>

          {formError ? (
            <p
              role="alert"
              className="mt-3 rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-sm text-danger"
            >
              {formError}
            </p>
          ) : null}
        </>
      )}
    </section>
  );
}
