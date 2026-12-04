import "client-only";

import { useEffect, useState } from "react";
import type { User } from "firebase/auth";
import type { MessagePayload } from "firebase/messaging";
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type DocumentData,
  type DocumentSnapshot,
  type Timestamp,
} from "firebase/firestore";

import { auth, db, firebaseApp } from "@/lib/firebase/client";
import type {
  AppNotification,
  AppNotificationType,
  PushRequest,
} from "./types";

const VAPID_KEY = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY;
const DEVICE_KEY = "readycheck.push.device-id";
const OPT_OUT_KEY = "readycheck.push.opted-out";
const REGISTERED_KEY = "readycheck.push.registered";
const STATE_EVENT = "readycheck:push-state";

export const pushConfigured = Boolean(VAPID_KEY);

/** True when the player explicitly turned push off on this device. */
export function pushOptedOut() {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem(OPT_OUT_KEY) === "1";
}

function setPushOptedOut(value: boolean) {
  if (typeof window === "undefined") return;

  if (value) {
    window.localStorage.setItem(OPT_OUT_KEY, "1");
  } else {
    window.localStorage.removeItem(OPT_OUT_KEY);
  }

  window.dispatchEvent(new Event(STATE_EVENT));
}

/**
 * True once this browser recorded an FCM token for the signed-in account.
 * Permission alone is not enough: a player can allow notifications straight
 * from the browser's site settings, and that must not make the card claim push
 * is on before a token exists.
 */
export function pushRegistered() {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem(REGISTERED_KEY) === "1";
}

function setPushRegistered(value: boolean) {
  if (typeof window === "undefined") return;

  if (value) {
    window.localStorage.setItem(REGISTERED_KEY, "1");
  } else {
    window.localStorage.removeItem(REGISTERED_KEY);
  }

  window.dispatchEvent(new Event(STATE_EVENT));
}

/**
 * Lets the settings card re-read the push state after enabling or disabling,
 * in addition to the browser's own permission-change event.
 */
export function subscribeToPushState(onChange: () => void) {
  if (typeof window === "undefined") return () => {};

  window.addEventListener(STATE_EVENT, onChange);
  return () => window.removeEventListener(STATE_EVENT, onChange);
}

export type PushRegistrationResult =
  | { status: "granted" }
  | { status: "denied" }
  | { status: "dismissed" }
  | { status: "unsupported" }
  | { status: "unconfigured" };

function newDeviceId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function deviceId() {
  const existing = window.localStorage.getItem(DEVICE_KEY);
  if (existing) return existing;

  const id = newDeviceId();
  window.localStorage.setItem(DEVICE_KEY, id);
  return id;
}

async function messagingSupported() {
  try {
    const { isSupported } = await import("firebase/messaging");
    return await isSupported();
  } catch {
    return false;
  }
}

async function messagingInstance() {
  const { getMessaging } = await import("firebase/messaging");
  return getMessaging(firebaseApp);
}

/**
 * FCM auto-displays a `notification` payload only when the app has no visible
 * client. While Ready Check is open the service worker forwards the message to
 * the page instead, so show the OS notification ourselves. Android Chrome
 * forbids `new Notification()`, so go through the service worker registration.
 *
 * Returns an unsubscribe function; call it when the app shell unmounts.
 */
export async function listenForForegroundPush() {
  if (
    typeof window === "undefined" ||
    !("Notification" in window) ||
    !("serviceWorker" in navigator)
  ) {
    return () => {};
  }

  if (!(await messagingSupported())) {
    return () => {};
  }

  const { onMessage } = await import("firebase/messaging");
  const messaging = await messagingInstance();

  return onMessage(messaging, (payload) => {
    void showForegroundNotification(payload);
  });
}

async function showForegroundNotification(payload: MessagePayload) {
  if (Notification.permission !== "granted") return;

  const title = payload.notification?.title ?? "Ready Check";
  const body = payload.notification?.body ?? "";
  const data = payload.data ?? {};
  const url =
    typeof data.url === "string" && data.url.startsWith("/")
      ? data.url
      : "/notifications";

  try {
    const registration = await navigator.serviceWorker.ready;

    await registration.showNotification(title, {
      body,
      icon: "/icons/icon-192.png",
      // Replace the previous reminder for the same lobby instead of stacking.
      tag: data.lobbyId
        ? `${data.type ?? "ready-check"}-${data.lobbyId}`
        : "ready-check",
      // The service worker's click handler reads this. Do not reuse FCM_MSG:
      // Firebase's own handler focuses a window without navigating it.
      data: { readyCheckUrl: url },
    });
  } catch (error) {
    console.warn("Could not show the foreground push notification", error);
  }
}

/**
 * Asks for notification permission (when needed), registers the Firebase
 * messaging service worker, and records this browser's FCM token.
 *
 * The token is stored in `devices/{deviceId}` rather than under the user so a
 * shared browser can move the device from one account to another on the next
 * sign-in.
 */
export async function registerForPush(
  user: User,
): Promise<PushRegistrationResult> {
  if (
    typeof window === "undefined" ||
    !("Notification" in window) ||
    !("serviceWorker" in navigator) ||
    !("PushManager" in window)
  ) {
    return { status: "unsupported" };
  }

  if (!VAPID_KEY) {
    return { status: "unconfigured" };
  }

  // Ask for permission before any other await: browsers only show the prompt
  // while the click's user activation is still live.
  if (Notification.permission !== "granted") {
    const permission = await Notification.requestPermission();

    if (permission !== "granted") {
      return { status: permission === "denied" ? "denied" : "dismissed" };
    }
  }

  if (!(await messagingSupported())) {
    return { status: "unsupported" };
  }

  const registration = await navigator.serviceWorker.register(
    "/firebase-messaging-sw.js",
    { scope: "/" },
  );
  await navigator.serviceWorker.ready;

  const { getToken } = await import("firebase/messaging");
  const messaging = await messagingInstance();
  const token = await getToken(messaging, {
    vapidKey: VAPID_KEY,
    serviceWorkerRegistration: registration,
  });

  if (!token) {
    throw new Error("Firebase did not return a push registration token.");
  }

  await setDoc(doc(db, "devices", deviceId()), {
    uid: user.uid,
    token,
    userAgent: navigator.userAgent.slice(0, 400),
    platform: (navigator.platform || "web").slice(0, 40),
    updatedAt: serverTimestamp(),
  });

  // Enabling is a fresh opt-in, even if the browser still remembers an older
  // grant from before the player turned push off.
  setPushOptedOut(false);
  setPushRegistered(true);

  return { status: "granted" };
}

/**
 * Removes this browser's token. Used on sign-out so a signed-out device stops
 * receiving another account's reminders. The device id is kept so the next
 * sign-in reuses the same document.
 */
export async function unregisterFromPush() {
  if (typeof window === "undefined") return;

  const id = window.localStorage.getItem(DEVICE_KEY);

  if (id) {
    try {
      await deleteDoc(doc(db, "devices", id));
    } catch (error) {
      console.warn("Could not remove this device's push record", error);
    }
  }

  try {
    if (await messagingSupported()) {
      const { deleteToken } = await import("firebase/messaging");
      await deleteToken(await messagingInstance());
    }
  } catch (error) {
    console.warn("Could not revoke this browser's push token", error);
  }

  setPushRegistered(false);
}

/**
 * Turns push off for this device on purpose (unlike sign-out, which only
 * revokes the token). The opt-out survives page loads and account switches
 * until the player presses Enable again.
 */
export async function disablePush() {
  await unregisterFromPush();
  setPushOptedOut(true);
}

/**
 * Best-effort push after the Firestore transaction that recorded the nudge,
 * room notice, or new lobby. The in-app event is already written, so a push
 * failure never loses the action.
 */
export async function requestPush(payload: PushRequest) {
  const user = auth.currentUser;
  if (!user) return;

  const idToken = await user.getIdToken();
  const response = await fetch("/api/notifications/send", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(payload),
    keepalive: true,
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      error?: string;
    } | null;

    throw new Error(body?.error ?? "Could not send the push notification.");
  }
}

function toNotification(
  snapshot: DocumentSnapshot<DocumentData>,
): AppNotification {
  const data = snapshot.data() ?? {};
  const type: AppNotificationType =
    data.type === "notice"
      ? "notice"
      : data.type === "lobby"
        ? "lobby"
        : "nudge";

  return {
    id: snapshot.id,
    type,
    title: (data.title as string) ?? "Ready Check",
    body: (data.body as string) ?? "",
    url: (data.url as string) ?? "/guilds",
    guildId: (data.guildId as string) ?? "",
    guildName: (data.guildName as string) ?? "",
    lobbyId: (data.lobbyId as string) ?? "",
    lobbyName: (data.lobbyName as string) ?? "",
    actorId: (data.actorId as string) ?? "",
    actorName: (data.actorName as string) ?? "A teammate",
    read: data.read === true,
    createdAt: (data.createdAt as Timestamp | null) ?? null,
  };
}

export function useNotifications(userId: string | undefined) {
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!userId) return;

    const inboxQuery = query(
      collection(db, "users", userId, "notifications"),
      orderBy("createdAt", "desc"),
      limit(50),
    );

    const unsubscribe = onSnapshot(
      inboxQuery,
      (snapshot) => {
        setNotifications(snapshot.docs.map(toNotification));
        setLoadedFor(userId);
        setError(null);
      },
      (snapshotError) => {
        console.error("Could not load notifications", snapshotError);
        // Never keep the previous account's inbox on screen if this query fails.
        setNotifications([]);
        setLoadedFor(userId);
        setError("Could not load your notifications.");
      },
    );

    return unsubscribe;
  }, [userId]);

  // Derive the visible list instead of clearing it inside the effect: when the
  // signed-in user changes (or signs out) the previous inbox stops rendering
  // immediately, and loading stays true until the new snapshot arrives.
  const current = loadedFor === userId ? notifications : [];

  return {
    notifications: current,
    unread: current.filter((notification) => !notification.read).length,
    loading: Boolean(userId) && loadedFor !== userId,
    error: loadedFor === userId ? error : null,
  };
}

export async function markNotificationRead(
  userId: string,
  notificationId: string,
) {
  await updateDoc(doc(db, "users", userId, "notifications", notificationId), {
    read: true,
  });
}

export async function markAllNotificationsRead(
  userId: string,
  notificationIds: string[],
) {
  if (notificationIds.length === 0) return;

  const batch = writeBatch(db);

  for (const notificationId of notificationIds) {
    batch.update(doc(db, "users", userId, "notifications", notificationId), {
      read: true,
    });
  }

  await batch.commit();
}

export async function deleteNotification(
  userId: string,
  notificationId: string,
) {
  await deleteDoc(doc(db, "users", userId, "notifications", notificationId));
}

/**
 * Asks the server to remove every inbox entry that points at a lobby. Only
 * works after the lobby document is gone, which means no new notification can
 * be written for it.
 */
export async function requestNotificationCleanup(
  guildId: string,
  lobbyId: string,
) {
  const user = auth.currentUser;
  if (!user) return;

  const idToken = await user.getIdToken();
  const response = await fetch("/api/notifications/cleanup", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ guildId, lobbyId }),
    keepalive: true,
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      error?: string;
    } | null;

    throw new Error(body?.error ?? "Could not clean up lobby notifications.");
  }
}
