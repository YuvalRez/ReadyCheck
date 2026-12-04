"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getDoc, doc } from "firebase/firestore";
import {
  ArrowLeft,
  Bell,
  Check,
  CheckCheck,
  Megaphone,
  Swords,
  Trash2,
} from "lucide-react";

import { PushSettings } from "@/components/notifications/push-settings";
import { useAuth } from "@/components/providers/auth-provider";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { db } from "@/lib/firebase/client";
import {
  deleteNotification,
  markAllNotificationsRead,
  markNotificationRead,
  useNotifications,
} from "@/lib/notifications/api";
import type { AppNotification } from "@/lib/notifications/types";
import { cn, timeAgo } from "@/lib/utils";

function NotificationIcon({ notification }: { notification: AppNotification }) {
  return (
    <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-border bg-surface-2 text-primary">
      {notification.type === "notice" ? (
        <Megaphone className="h-4 w-4" />
      ) : notification.type === "lobby" ? (
        <Swords className="h-4 w-4" />
      ) : (
        <Bell className="h-4 w-4" />
      )}
    </span>
  );
}

export function NotificationsView() {
  const { user } = useAuth();
  const router = useRouter();
  const { notifications, unread, loading, error } = useNotifications(user?.uid);
  const [marking, setMarking] = useState(false);
  const [markingId, setMarkingId] = useState<string | null>(null);
  const [pendingRemove, setPendingRemove] = useState<AppNotification | null>(
    null,
  );
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);

  async function handleMarkAll() {
    if (!user || unread === 0) return;

    setMarking(true);

    try {
      await markAllNotificationsRead(
        user.uid,
        notifications
          .filter((notification) => !notification.read)
          .map((notification) => notification.id),
      );
    } catch (markError) {
      console.error("Could not mark notifications as read", markError);
    } finally {
      setMarking(false);
    }
  }

  /** Clear the unread badge without leaving the inbox. */
  async function handleMarkRead(notification: AppNotification) {
    if (!user || notification.read) return;

    setMarkingId(notification.id);

    try {
      await markNotificationRead(user.uid, notification.id);
    } catch (markError) {
      console.error("Could not mark a notification as read", markError);
    } finally {
      setMarkingId(null);
    }
  }

  function requestRemove(notification: AppNotification) {
    setRemoveError(null);
    setPendingRemove(notification);
  }

  async function handleRemove() {
    if (!user || !pendingRemove) return;

    setRemoving(true);
    setRemoveError(null);

    try {
      await deleteNotification(user.uid, pendingRemove.id);
      setPendingRemove(null);
    } catch (removeFailure) {
      console.error("Could not remove a notification", removeFailure);
      setRemoveError("Could not remove that notification. Please try again.");
    } finally {
      setRemoving(false);
    }
  }

  /**
   * Inbox entries outlive the lobby (or even the guild) they describe. Check
   * the target before navigating so a stale notification lands somewhere
   * useful instead of a missing page.
   */
  async function handleOpen(notification: AppNotification) {
    if (user && !notification.read) {
      markNotificationRead(user.uid, notification.id).catch((readError) => {
        console.error("Could not mark a notification as read", readError);
      });
    }

    if (!notification.guildId || !notification.lobbyId) {
      router.push(notification.url);
      return;
    }

    let href = notification.url;

    try {
      const lobby = await getDoc(
        doc(
          db,
          "guilds",
          notification.guildId,
          "lobbies",
          notification.lobbyId,
        ),
      );

      if (!lobby.exists()) {
        const guild = await getDoc(doc(db, "guilds", notification.guildId));
        href = guild.exists()
          ? `/guilds/${notification.guildId}/lobbies`
          : "/guilds";
      }
    } catch {
      // A deleted guild makes the lobby and guild reads fail with
      // permission-denied, so land on the guild list instead of a dead route.
      href = "/guilds";
    }

    router.push(href);
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6 sm:py-10">
      <Link
        href="/guilds"
        className="inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        All guilds
      </Link>

      <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.22em] text-muted">
            Inbox
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">
            Notifications
          </h1>
          <p className="mt-1.5 text-sm text-muted">
            Lobby announcements, nudges, and room notices from your guilds.
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={handleMarkAll}
          loading={marking}
          disabled={unread === 0}
        >
          {!marking ? <CheckCheck className="h-4 w-4" /> : null}
          Mark all read
        </Button>
      </div>

      <PushSettings />

      {error ? (
        <p
          role="alert"
          className="mt-6 rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-sm text-danger"
        >
          {error}
        </p>
      ) : loading ? (
        <div className="mt-10 flex items-center justify-center gap-3 rounded-2xl border border-border bg-surface/40 px-6 py-14 text-sm text-muted">
          <Spinner className="h-4 w-4 text-primary" />
          Loading notifications
        </div>
      ) : notifications.length === 0 ? (
        <div className="mt-8 flex flex-col items-center rounded-2xl border border-dashed border-border bg-surface/40 px-6 py-14 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-2xl border border-border bg-surface text-muted">
            <Bell className="h-5 w-5" />
          </span>
          <h2 className="mt-4 text-lg font-medium">All caught up</h2>
          <p className="mt-1 max-w-sm text-sm text-muted">
            Lobby announcements, nudges, and room notices will show up here.
            Enable push above to get them when the app is in the background.
          </p>
        </div>
      ) : (
        <ol className="mt-6 divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface/50">
          {notifications.map((notification) => (
            <li key={notification.id}>
              <div
                className={cn(
                  "flex items-stretch transition-colors hover:bg-surface-2/70",
                  !notification.read && "bg-primary/5",
                )}
              >
                <Link
                  href={notification.url}
                  onClick={(event) => {
                    // Keep normal open-in-new-tab behaviour for modifier clicks.
                    if (
                      event.metaKey ||
                      event.ctrlKey ||
                      event.shiftKey ||
                      event.altKey ||
                      event.button !== 0
                    ) {
                      return;
                    }

                    event.preventDefault();
                    void handleOpen(notification);
                  }}
                  className="flex min-w-0 flex-1 items-start gap-3 px-4 py-4"
                >
                  <NotificationIcon notification={notification} />

                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{notification.title}</p>
                    <p className="mt-0.5 text-sm text-muted">
                      {notification.body}
                    </p>
                    <p className="mt-1.5 text-xs text-muted">
                      {notification.guildName
                        ? `${notification.guildName} · `
                        : ""}
                      {timeAgo(notification.createdAt)}
                    </p>
                  </div>

                  {!notification.read ? (
                    <span
                      aria-label="Unread"
                      className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary"
                    />
                  ) : null}
                </Link>

                <div className="flex shrink-0 items-center gap-1 pr-2">
                  {!notification.read ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => void handleMarkRead(notification)}
                      loading={markingId === notification.id}
                      aria-label={`Mark "${notification.title}" as read`}
                      title="Mark as read"
                    >
                      {markingId !== notification.id ? (
                        <Check className="h-4 w-4" />
                      ) : null}
                      <span className="hidden sm:inline">Mark read</span>
                    </Button>
                  ) : null}

                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => requestRemove(notification)}
                    aria-label={`Remove "${notification.title}"`}
                    title="Remove notification"
                  >
                    <Trash2 className="h-4 w-4" />
                    <span className="hidden sm:inline">Remove</span>
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}

      <Dialog
        open={pendingRemove !== null}
        onClose={() => {
          if (removing) return;
          setPendingRemove(null);
          setRemoveError(null);
        }}
        title="Remove this notification?"
        description={
          pendingRemove
            ? `"${pendingRemove.title}" will be removed from your inbox. This cannot be undone.`
            : undefined
        }
      >
        {removeError ? (
          <p
            role="alert"
            className="mb-4 rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-sm text-danger"
          >
            {removeError}
          </p>
        ) : null}

        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              setPendingRemove(null);
              setRemoveError(null);
            }}
            disabled={removing}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="danger"
            onClick={() => void handleRemove()}
            loading={removing}
          >
            Remove
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
