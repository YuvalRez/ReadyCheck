import { getApp, getApps, initializeApp, type FirebaseOptions } from "firebase/app";
import { connectAuthEmulator, getAuth } from "firebase/auth";
import { connectFirestoreEmulator, getFirestore } from "firebase/firestore";

export const useFirebaseEmulators =
  process.env.NEXT_PUBLIC_USE_EMULATORS === "true";

const firebaseConfig: FirebaseOptions = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

if (!useFirebaseEmulators && !firebaseConfig.apiKey) {
  throw new Error(
    "Firebase is not configured. Copy .env.example to .env.local and fill in " +
      "the web app config, or set NEXT_PUBLIC_USE_EMULATORS=true to develop " +
      "against the local emulator suite.",
  );
}

export const firebaseApp = getApps().length ? getApp() : initializeApp(firebaseConfig);

export const auth = getAuth(firebaseApp);
export const db = getFirestore(firebaseApp);

type FirebaseGlobals = typeof globalThis & {
  __readyCheckEmulatorsConnected?: boolean;
};

// Guard with a global flag so Fast Refresh can re-evaluate this module without
// trying to connect the emulators a second time.
if (typeof window !== "undefined" && useFirebaseEmulators) {
  const globals = globalThis as FirebaseGlobals;

  if (!globals.__readyCheckEmulatorsConnected) {
    connectAuthEmulator(auth, "http://127.0.0.1:9099", {
      disableWarnings: true,
    });
    connectFirestoreEmulator(db, "127.0.0.1", 8080);
    globals.__readyCheckEmulatorsConnected = true;
  }
}
