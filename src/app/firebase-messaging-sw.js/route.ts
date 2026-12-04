const FIREBASE_VERSION = "13.4.0";

function serviceWorkerScript() {
  const config = {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? "",
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ?? "",
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "",
    storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ?? "",
    messagingSenderId:
      process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? "",
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID ?? "",
  };

  return `/* Ready Check Firebase Cloud Messaging worker.
 *
 * Generated from public Firebase config so it cannot drift from the app. The
 * Firebase SDK displays background notifications automatically (the server
 * sends a notification payload) and handles notification clicks by opening
 * webpush.fcmOptions.link.
 */
importScripts("https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-messaging-compat.js");

firebase.initializeApp(${JSON.stringify(config)});

try {
  firebase.messaging();
} catch (error) {
  console.error("Ready Check push worker could not start", error);
}

// Notifications shown by the page for foreground messages carry a
// readyCheckUrl. Focus an existing app window and navigate it there, or open a
// new one. Background notifications keep using Firebase's own click handler.
self.addEventListener("notificationclick", (event) => {
  const data = event.notification.data;
  const url = data && data.readyCheckUrl;

  if (typeof url !== "string" || !url) return;

  event.notification.close();

  event.waitUntil(
    (async () => {
      const target = new URL(url, self.location.origin);
      const windows = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      const existing = windows.find((client) => {
        try {
          return new URL(client.url).origin === target.origin;
        } catch {
          return false;
        }
      });

      if (existing) {
        try {
          await existing.focus();
          await existing.navigate(target.href);
          return;
        } catch {
          // Fall through and open a fresh window below.
        }
      }

      await self.clients.openWindow(target.href);
    })(),
  );
});

// A fetch handler keeps the app installable as a PWA. Every request is
// online-only, so the handler deliberately lets the network serve it.
self.addEventListener("fetch", () => {});
`;
}

export function GET() {
  return new Response(serviceWorkerScript(), {
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      "Cache-Control": "public, max-age=0, must-revalidate",
      "Service-Worker-Allowed": "/",
    },
  });
}
