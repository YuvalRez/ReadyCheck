"use client";

import { useEffect } from "react";

/**
 * Registers the root service worker on every page load. It carries the Firebase
 * messaging handlers plus a fetch listener, so the app is installable even
 * before the user enables notifications.
 */
export function ServiceWorkerRegistrar() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    navigator.serviceWorker
      .register("/firebase-messaging-sw.js", { scope: "/" })
      .catch((error) => {
        console.warn("Could not register the service worker", error);
      });
  }, []);

  return null;
}
