"use client";

import { Plus, Ticket, Users } from "lucide-react";

import { useAuth } from "@/components/providers/auth-provider";
import { Button } from "@/components/ui/button";

export default function GuildsPage() {
  const { user } = useAuth();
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
          <Button disabled title="Guild creation arrives in the next build">
            <Plus className="h-4 w-4" />
            Create guild
          </Button>
          <Button
            variant="secondary"
            disabled
            title="Invite codes arrive in the next build"
          >
            <Ticket className="h-4 w-4" />
            Join with code
          </Button>
        </div>
      </div>

      <div className="mt-10 flex flex-col items-center rounded-2xl border border-dashed border-border bg-surface/40 px-6 py-14 text-center">
        <span className="grid h-12 w-12 place-items-center rounded-2xl border border-border bg-surface text-muted">
          <Users className="h-5 w-5" />
        </span>
        <h2 className="mt-4 text-lg font-medium">No guilds yet</h2>
        <p className="mt-1 max-w-sm text-sm text-muted">
          A guild is your crew: the people you actually want to queue with.
          You&apos;ll be able to create one and invite people with a code.
        </p>
      </div>

      <p className="mt-4 text-center text-xs text-muted">
        Guild creation and invites land in the next build.
      </p>
    </div>
  );
}
