"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Plus, Ticket, Users } from "lucide-react";

import { CreateGuildForm } from "@/components/guilds/create-guild-form";
import { JoinGuildForm } from "@/components/guilds/join-guild-form";
import { useAuth } from "@/components/providers/auth-provider";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { useUserGuilds } from "@/lib/guilds/hooks";

export function GuildsView() {
  const { user } = useAuth();
  const { guilds, loading, error } = useUserGuilds(user?.uid);
  const [creating, setCreating] = useState(false);
  const [joining, setJoining] = useState(false);

  const firstName = user?.displayName?.trim().split(/\s+/)[0] ?? "player";

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
      <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.22em] text-muted">
            Your guilds
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">
            Hey {firstName}
          </h1>
          <p className="mt-1.5 text-sm text-muted">
            Create a guild, or join one with an invite code.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setCreating(true)}>
            <Plus className="h-4 w-4" />
            Create guild
          </Button>
          <Button variant="secondary" onClick={() => setJoining(true)}>
            <Ticket className="h-4 w-4" />
            Join with code
          </Button>
        </div>
      </div>

      {error ? (
        <p
          role="alert"
          className="mt-8 rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-sm text-danger"
        >
          {error}
        </p>
      ) : null}

      {loading ? (
        <div className="mt-10 flex items-center justify-center gap-3 rounded-2xl border border-border bg-surface/40 px-6 py-14 text-sm text-muted">
          <Spinner className="h-4 w-4 text-primary" />
          Loading your guilds
        </div>
      ) : guilds.length === 0 ? (
        <div className="mt-10 flex flex-col items-center rounded-2xl border border-dashed border-border bg-surface/40 px-6 py-14 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-2xl border border-border bg-surface text-muted">
            <Users className="h-5 w-5" />
          </span>
          <h2 className="mt-4 text-lg font-medium">No guilds yet</h2>
          <p className="mt-1 max-w-sm text-sm text-muted">
            A guild is your crew: the people you actually want to queue with.
            Create one, or ask someone for their invite code.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Button onClick={() => setCreating(true)}>
              <Plus className="h-4 w-4" />
              Create a guild
            </Button>
            <Button variant="secondary" onClick={() => setJoining(true)}>
              <Ticket className="h-4 w-4" />
              Use an invite code
            </Button>
          </div>
        </div>
      ) : (
        <ul className="mt-8 grid gap-3 sm:grid-cols-2">
          {guilds.map((guild) => (
            <li key={guild.id}>
              <Link
                href={`/guilds/${guild.id}`}
                className="group flex h-full flex-col justify-between gap-6 rounded-2xl border border-border bg-surface/70 p-5 transition-colors hover:border-primary/50 hover:bg-surface"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="text-lg font-medium tracking-tight">
                      {guild.name}
                    </h2>
                    <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                  </div>

                  <p className="mt-1 line-clamp-2 text-sm text-muted">
                    {guild.description || "No description yet."}
                  </p>
                </div>

                <span className="inline-flex items-center gap-1.5 text-xs text-muted">
                  <Users className="h-3.5 w-3.5" />
                  {guild.ownerId === user?.uid ? "You own this guild" : "Member"}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <Dialog
        open={creating}
        onClose={() => setCreating(false)}
        title="Create a guild"
        description="You become the owner and can invite people with a code."
      >
        <CreateGuildForm onCreated={() => setCreating(false)} />
      </Dialog>

      <Dialog
        open={joining}
        onClose={() => setJoining(false)}
        title="Join a guild"
        description="Enter the 8-character code someone shared with you."
      >
        <JoinGuildForm onJoined={() => setJoining(false)} />
      </Dialog>
    </div>
  );
}
