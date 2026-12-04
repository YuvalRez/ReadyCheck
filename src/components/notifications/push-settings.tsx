"use client";

import { useState, useSyncExternalStore } from "react";
import { BellOff, BellRing, Check, ShieldAlert } from "lucide-react";

import { useAuth } from "@/components/providers/auth-provider";
import { Button } from "@/components/ui/button";
import {
  disablePush,
  pushConfigured,
  pushOptedOut,
  pushRegistered,
  registerForPush,
  subscribeToPushState,
} from "@/lib/notifications/api";

type PushState =
  | "checking"
  | "unsupported"
  | "unconfigured"
  | "denied"
  | "off"
  | "on";

function pushState(): PushState {
  if (
    typeof window === "undefined" ||
    !("Notification" in window) ||
    !("serviceWorker" in navigator) ||
    !("PushManager" in window)
  ) {
    return "unsupported";
  }

  if (!pushConfigured) {
    return "unconfigured";
  }

  if (Notification.permission === "denied") {
    return "denied";
  }

  if (pushOptedOut()) {
    return "off";
  }

  // Permission granted from the browser's own settings still needs a token.
  if (!pushRegistered()) {
    return "off";
  }

  return Notification.permission === "granted" ? "on" : "off";
}

function subscribeToPermission(onChange: () => void) {
  const unsubscribeState = subscribeToPushState(onChange);

  if (
    typeof navigator === "undefined" ||
    !("permissions" in navigator) ||
    typeof navigator.permissions.query !== "function"
  ) {
    return unsubscribeState;
  }

  let disposed = false;
  let status: PermissionStatus | null = null;

  try {
    navigator.permissions
      .query({ name: "notifications" as PermissionName })
      .then((next) => {
        if (disposed) return;

        status = next;
        next.addEventListener("change", onChange);
      })
      .catch(() => {
        // Firefox and Safari do not always expose the notifications permission.
      });
  } catch {
    // Some browsers throw synchronously for unsupported permission names.
  }

  return () => {
    disposed = true;
    status?.removeEventListener("change", onChange);
    unsubscribeState();
  };
}

function serverPushState(): PushState {
  return "checking";
}

export function PushSettings() {
  const { user } = useAuth();
  const liveState = useSyncExternalStore(
    subscribeToPermission,
    pushState,
    serverPushState,
  );
  const [unsupported, setUnsupported] = useState(false);
  const [retry, setRetry] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [disabling, setDisabling] = useState(false);

  // Permission can be granted while token registration still failed (for
  // example when the rules are not deployed yet) or granted straight from the
  // browser's site settings. Keep showing the enable button until a token is
  // recorded, so the card never claims push is on without one.
  const state: PushState = unsupported
    ? "unsupported"
    : retry
      ? "off"
      : liveState;

  async function handleEnable() {
    if (!user) return;

    setMessage(null);
    setRetry(false);
    setPending(true);

    try {
      const result = await registerForPush(user);

      if (result.status === "granted") {
        setMessage("Push notifications are on for this device.");
      } else if (result.status === "dismissed") {
        setMessage(
          "Notification permission was dismissed. Try again when you're ready.",
        );
      } else if (result.status === "denied") {
        setMessage(
          "Notifications are still blocked for this site. Allow them in your browser settings, then try again.",
        );
      } else if (result.status === "unsupported") {
        setUnsupported(true);
      }
      // "unconfigured" is already reflected by the live state.
    } catch (error) {
      console.warn("Could not enable push notifications", error);
      setRetry(true);
      setMessage("Could not enable push notifications. Please try again.");
    } finally {
      setPending(false);
    }
  }

  async function handleDisable() {
    setMessage(null);
    setDisabling(true);

    try {
      await disablePush();
      setMessage(
        "Push notifications are off for this device. You can turn them back on anytime.",
      );
    } catch (error) {
      console.warn("Could not turn off push notifications", error);
      setMessage("Could not turn off push notifications. Please try again.");
    } finally {
      setDisabling(false);
    }
  }

  return (
    <section className="mt-6 rounded-2xl border border-border bg-surface/60 p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-border bg-surface-2 text-primary">
            {state === "denied" || state === "unsupported" ? (
              <BellOff className="h-4 w-4" />
            ) : state === "on" ? (
              <Check className="h-4 w-4 text-accent" />
            ) : (
              <BellRing className="h-4 w-4" />
            )}
          </span>

          <div>
            <h2 className="text-sm font-medium">Push notifications</h2>
            <p className="mt-1 max-w-lg text-xs text-muted">
              Get nudged even when Ready Check is in the background. Lobby
              announcements and room notices go to everyone in the guild; nudges
              go only to the player you nudge.
            </p>

            {state === "checking" ? (
              <p className="mt-2 text-xs text-muted">Checking this browser…</p>
            ) : state === "on" ? (
              <p className="mt-2 text-xs text-accent">
                Notifications are on for this device.
              </p>
            ) : state === "denied" ? (
              <p className="mt-2 flex items-start gap-1.5 text-xs text-danger">
                <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                Notifications are blocked for this site. Allow them in your
                browser settings, then tap Try again. If the prompt never
                appears, reload this page once.
              </p>
            ) : state === "unsupported" ? (
              <p className="mt-2 text-xs text-muted">
                This browser does not support web push. On Android, use Chrome
                with Ready Check installed or open in a tab.
              </p>
            ) : state === "unconfigured" ? (
              <p className="mt-2 text-xs text-danger">
                Push is not configured on this deployment. Add the Firebase web
                push certificate key first.
              </p>
            ) : null}
          </div>
        </div>

        {state === "off" || state === "denied" ? (
          <Button onClick={handleEnable} loading={pending}>
            {!pending ? <BellRing className="h-4 w-4" /> : null}
            {state === "denied" ? "Try again" : "Enable notifications"}
          </Button>
        ) : state === "on" ? (
          <Button
            variant="secondary"
            onClick={handleDisable}
            loading={disabling}
          >
            {!disabling ? <BellOff className="h-4 w-4" /> : null}
            Turn off notifications
          </Button>
        ) : null}
      </div>

      {message ? (
        <p
          role="status"
          className="mt-4 rounded-xl border border-border bg-surface-2 px-3.5 py-2.5 text-xs text-muted"
        >
          {message}
        </p>
      ) : null}
    </section>
  );
}
