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
