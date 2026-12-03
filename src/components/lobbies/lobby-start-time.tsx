"use client";

import { useState } from "react";
import { CalendarClock, Pencil } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { LobbyError, setLobbyStartTime } from "@/lib/lobbies/api";
import type { Lobby } from "@/lib/lobbies/types";
import { datetimeLocalValue, formatDateTime } from "@/lib/utils";

export function LobbyStartTime({
  guildId,
  lobby,
  canManage,
}: {
  guildId: string;
  lobby: Lobby;
  canManage: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(() => datetimeLocalValue(lobby.startsAt));
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<"save" | "clear" | null>(null);

  function openDialog() {
    setValue(datetimeLocalValue(lobby.startsAt));
    setError(null);
    setOpen(true);
  }

  async function save(startsAt: Date | null) {
    setError(null);
    setPending(startsAt ? "save" : "clear");

    try {
      await setLobbyStartTime(guildId, lobby.id, startsAt);
      setOpen(false);
    } catch (saveError) {
      setError(
        saveError instanceof LobbyError
          ? saveError.message
          : "Could not save the start time.",
      );
    } finally {
      setPending(null);
    }
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!value) {
      void save(null);
      return;
    }

    const startsAt = new Date(value);

    if (Number.isNaN(startsAt.getTime())) {
      setError("Pick a valid date and time.");
      return;
    }

    void save(startsAt);
  }

  return (
    <>
      <section className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface/60 px-5 py-4">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-border bg-surface-2 text-muted">
            <CalendarClock className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-xs uppercase tracking-wider text-muted">
              Starts at
            </p>
            <p className="truncate text-sm font-medium">
              {lobby.startsAt ? formatDateTime(lobby.startsAt) : "No time set yet"}
            </p>
          </div>
        </div>

        {canManage ? (
          <Button variant="ghost" size="sm" onClick={openDialog}>
            <Pencil className="h-3.5 w-3.5" />
            {lobby.startsAt ? "Change time" : "Set time"}
          </Button>
        ) : null}
      </section>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={lobby.startsAt ? "Change start time" : "Set start time"}
        description="Everyone in the lobby sees this. Leave it empty to remove the time."
      >
        <form className="space-y-4" onSubmit={handleSubmit} noValidate>
          <Input
            label="Start time"
            name="startsAt"
            type="datetime-local"
            value={value}
            onChange={(event) => {
              setValue(event.target.value);
              setError(null);
            }}
          />

          {error ? (
            <p
              role="alert"
              className="rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-sm text-danger"
            >
              {error}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center justify-end gap-2">
            {lobby.startsAt ? (
              <Button
                type="button"
                variant="ghost"
                loading={pending === "clear"}
                onClick={() => void save(null)}
              >
                Clear time
              </Button>
            ) : null}

            <Button type="submit" loading={pending === "save"}>
              Save time
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
