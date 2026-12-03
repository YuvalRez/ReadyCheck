"use client";

import Link from "next/link";
import { ArrowRight, Plus, Swords } from "lucide-react";

import { LobbyRow } from "@/components/lobbies/lobby-card";
import { RulesNotice } from "@/components/ui/rules-notice";
import { Spinner } from "@/components/ui/spinner";
import { useGuildLobbies } from "@/lib/lobbies/hooks";

export function GuildLobbies({ guildId }: { guildId: string }) {
  const { lobbies, loading, error } = useGuildLobbies(guildId);
  const open = lobbies.filter((lobby) => lobby.status === "open").slice(0, 4);

  return (
    <section className="mt-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-medium">
            Lobbies
            {open.length > 0 ? (
              <span className="ml-2 text-muted">{open.length}</span>
            ) : null}
          </h2>
          <p className="text-xs text-muted">
            Open a squad, fill the slots, and let the waitlist handle the rest.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/guilds/${guildId}/lobbies`}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-sm text-muted transition-colors hover:bg-surface-2 hover:text-foreground"
          >
            View all
            <ArrowRight className="h-4 w-4" />
          </Link>

          <Link
            href={`/guilds/${guildId}/lobbies?new=1`}
            className="inline-flex h-9 items-center gap-2 rounded-xl bg-primary px-3 text-sm font-medium text-white shadow-[0_10px_30px_-12px_rgba(124,108,255,0.9)] transition-colors hover:bg-primary-hover"
          >
            <Plus className="h-4 w-4" />
            New lobby
          </Link>
        </div>
      </div>

      {error ? (
        <div className="mt-3">
          <RulesNotice feature="the lobbies" />
        </div>
      ) : loading ? (
        <div className="mt-3 flex items-center gap-2 text-sm text-muted">
          <Spinner className="h-4 w-4" />
          Loading lobbies
        </div>
      ) : open.length === 0 ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-border bg-surface/40 px-5 py-5">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-border bg-surface text-muted">
              <Swords className="h-4 w-4" />
            </span>
            <p className="text-sm text-muted">
              No open lobbies. Any member can host one.
            </p>
          </div>
        </div>
      ) : (
        <ul className="mt-3 space-y-2">
          {open.map((lobby) => (
            <li key={lobby.id}>
              <LobbyRow guildId={guildId} lobby={lobby} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
