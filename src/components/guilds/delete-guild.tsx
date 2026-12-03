"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";

import { useAuth } from "@/components/providers/auth-provider";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { GuildError, deleteGuild } from "@/lib/guilds/api";
import type { Guild } from "@/lib/guilds/types";

const CONFIRMATION = "DELETE GUILD";

export function DeleteGuild({ guild }: { guild: Guild }) {
  const router = useRouter();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const confirmed = confirmation === CONFIRMATION;

  function openDialog() {
    setConfirmation("");
    setError(null);
    setOpen(true);
  }

  async function handleDelete(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!user || !confirmed) return;

    setError(null);
    setPending(true);

    try {
      await deleteGuild(user, guild.id);
      router.replace("/guilds");
    } catch (deleteError) {
      setError(
        deleteError instanceof GuildError
          ? deleteError.message
          : "Could not delete this guild. Please try again.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <section className="mt-6 rounded-2xl border border-danger/30 bg-danger/5 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-sm font-medium text-danger">Danger zone</h2>
            <p className="mt-1 max-w-xl text-xs text-muted">
              Deleting this guild removes its members, lobbies, games, Discord
              servers, invite code, and activity. This cannot be undone.
            </p>
          </div>

          <Button variant="danger" onClick={openDialog}>
            <Trash2 className="h-4 w-4" />
            Delete guild
          </Button>
        </div>
      </section>

      <Dialog
        open={open}
        onClose={() => {
          if (pending) return;
          setOpen(false);
        }}
        title={`Delete ${guild.name}?`}
        description="This permanently deletes the guild for every member."
      >
        <form className="space-y-4" onSubmit={handleDelete} noValidate>
          <div className="rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-sm text-danger">
            Type <span className="font-mono font-semibold">{CONFIRMATION}</span>{" "}
            in all caps to confirm.
          </div>

          <Input
            label="Confirmation"
            name="confirmation"
            value={confirmation}
            placeholder={CONFIRMATION}
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => {
              setConfirmation(event.target.value);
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
            <Button
              type="button"
              variant="ghost"
              disabled={pending}
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="danger"
              loading={pending}
              disabled={!confirmed}
            >
              <Trash2 className="h-4 w-4" />
              Delete guild
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
