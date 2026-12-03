"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ExternalLink,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";

import { AddDiscordServerForm } from "@/components/guilds/add-discord-server-form";
import { useAuth } from "@/components/providers/auth-provider";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { useGuildServers } from "@/lib/guilds/hooks";
import {
  isServerStale,
  removeGuildServer,
  revalidateGuildServers,
} from "@/lib/guilds/servers";

export function DiscordServers({
  guildId,
  canManage,
}: {
  guildId: string;
  canManage: boolean;
}) {
  const { servers, loading, error } = useGuildServers(guildId);
  const { user } = useAuth();
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // The weekly sweep runs opportunistically: no scheduler exists yet, so the
  // first owner/admin to open the guild re-checks links older than a week.
  const attempted = useRef<Set<string>>(new Set());
  const sweeping = useRef(false);

  useEffect(() => {
    if (!canManage) return;

    const stale = servers.filter(
      (server) =>
        server.status === "live" &&
        isServerStale(server) &&
        !attempted.current.has(server.id),
    );

    if (stale.length === 0 || sweeping.current) return;

    sweeping.current = true;
    stale.forEach((server) => attempted.current.add(server.id));

    revalidateGuildServers(guildId, stale)
      .catch((sweepError) => {
        console.error("Weekly Discord link check failed", sweepError);
      })
      .finally(() => {
        sweeping.current = false;
      });
  }, [canManage, guildId, servers]);

  async function handleRecheck() {
    setActionError(null);
    setBusy("check");

    try {
      await revalidateGuildServers(guildId, servers);
    } catch (checkError) {
      console.error("Could not re-check Discord links", checkError);
      setActionError("Could not check the links right now. Try again later.");
    } finally {
      setBusy(null);
    }
  }

  async function handleRemove(serverId: string, name: string) {
    if (!user) return;
    if (
      !window.confirm(
        `Remove ${name} from this guild's servers? Any lobby using it will lose its Discord link.`,
      )
    ) {
      return;
    }

    setActionError(null);
    setBusy(`remove:${serverId}`);

    try {
      await removeGuildServer(user, guildId, serverId);
    } catch (removeError) {
      console.error("Could not remove Discord server", removeError);
      setActionError("Could not remove that server. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="mt-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-medium">
            Discord servers
            {servers.length > 0 ? (
              <span className="ml-2 text-muted">{servers.length}</span>
            ) : null}
          </h2>
          <p className="text-xs text-muted">
            Where lobbies meet up. Owners and admins manage this list.
          </p>
        </div>

        {canManage && !error ? (
          <div className="flex flex-wrap items-center gap-1">
            {servers.length > 0 ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={handleRecheck}
                loading={busy === "check"}
              >
                <RefreshCw className="h-4 w-4" />
                Check links
              </Button>
            ) : null}

            <Button size="sm" onClick={() => setAdding(true)}>
              <Plus className="h-4 w-4" />
              Add server
            </Button>
          </div>
        ) : null}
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
        <div
          role="alert"
          className="mt-3 rounded-2xl border border-danger/30 bg-danger/10 px-5 py-4"
        >
          <p className="text-sm font-medium text-danger">
            Can&apos;t load the Discord servers
          </p>
          <p className="mt-1 text-sm text-muted">
            Firestore is denying reads, which almost always means the deployed
            rules are out of date. Publish the current{" "}
            <code className="rounded bg-surface-2 px-1 py-0.5 text-xs">
              firestore.rules
            </code>{" "}
            to this project, then reload this page.
          </p>
        </div>
      ) : loading ? (
        <div className="mt-3 flex items-center gap-2 text-sm text-muted">
          <Spinner className="h-4 w-4" />
          Loading servers
        </div>
      ) : servers.length === 0 ? (
        <div className="mt-3 rounded-2xl border border-dashed border-border bg-surface/40 px-5 py-6 text-sm text-muted">
          {canManage ? (
            <div className="flex flex-col items-start gap-3">
              <p>
                No Discord server yet. Add one so your guild knows where to
                meet when a lobby fills.
              </p>
              <Button size="sm" onClick={() => setAdding(true)}>
                <Plus className="h-4 w-4" />
                Add server
              </Button>
            </div>
          ) : (
            <p>
              No Discord server has been added yet. An owner or admin can add
              one.
            </p>
          )}
        </div>
      ) : (
        <ul className="mt-3 divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface/50">
          {servers.map((server) => (
            <li
              key={server.id}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
            >
              <div className="flex min-w-0 items-center gap-3">
                {server.iconUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- Discord CDN icon, not an optimised asset
                  <img
                    src={server.iconUrl}
                    alt=""
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="h-9 w-9 shrink-0 rounded-xl border border-border object-cover"
                  />
                ) : (
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-border bg-surface-2 text-xs font-semibold uppercase text-muted">
                    {server.name.slice(0, 2)}
                  </span>
                )}

                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{server.name}</p>
                  <p className="truncate text-xs text-muted">
                    discord.gg/{server.code}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1">
                {server.status === "invalid" ? (
                  <span className="inline-flex items-center gap-1 rounded-lg border border-danger/40 bg-danger/10 px-2 py-1 text-xs text-danger">
                    <AlertTriangle className="h-3 w-3" />
                    Link expired
                  </span>
                ) : null}

                <a
                  href={server.inviteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-sm text-muted transition-colors hover:bg-surface-2 hover:text-foreground"
                >
                  <ExternalLink className="h-4 w-4" />
                  Open
                </a>

                {canManage ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    loading={busy === `remove:${server.id}`}
                    onClick={() => handleRemove(server.id, server.name)}
                    className="text-danger hover:bg-danger/10 hover:text-danger"
                    aria-label={`Remove ${server.name}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}

      <Dialog
        open={adding}
        onClose={() => setAdding(false)}
        title="Add a Discord server"
        description="Paste an invite link. If the server is already listed, its invite is refreshed."
      >
        <AddDiscordServerForm
          guildId={guildId}
          onAdded={() => setAdding(false)}
        />
      </Dialog>
    </section>
  );
}
