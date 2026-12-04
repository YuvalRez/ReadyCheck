"use client";

import { useEffect } from "react";

import { useAuth } from "@/components/providers/auth-provider";
import {
  listenForForegroundPush,
  pushOptedOut,
  registerForPush,
} from "@/lib/notifications/api";

/**
 * Refreshes this device's FCM token after sign-in (and after the browser has
 * already granted notification permission). Registering again is idempotent:
 * it reuses the same device document and updates the token if Firebase rotated
 * it while the app was closed.
 */
export function PushRegistrar() {
  const { user } = useAuth();

  // Firebase only shows an OS notification for a message that arrives while no
  // app window is visible. Keep a listener mounted so messages received in the
  // foreground still alert the phone.
  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;

    listenForForegroundPush()
      .then((stop) => {
        if (active) {
          unsubscribe = stop;
        } else {
          stop();
        }
      })
      .catch((error) => {
        console.warn("Could not listen for foreground push", error);
      });

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);

  useEffect(() => {
    if (!user) return;
    if (typeof window === "undefined" || !("Notification" in window)) return;
    if (Notification.permission !== "granted") return;
    // The player turned push off for this device from the Notifications page.
    if (pushOptedOut()) return;

    let active = true;
    const timer = window.setTimeout(() => {
      if (!active) return;

      registerForPush(user).catch((error) => {
        console.warn("Could not refresh this device's push registration", error);
      });
    }, 1500);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [user]);

  return null;
}
