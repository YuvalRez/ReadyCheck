import type { User } from "firebase/auth";
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";

import { db } from "./client";

export function displayNameFor(user: User) {
  const name = user.displayName?.trim();
  if (name) return name;

  const emailPrefix = user.email?.split("@")[0]?.trim();
  return emailPrefix || "Player";
}

export type ProfileDetails = {
  displayName: string;
  photoURL: string | null;
};

/**
 * The Firestore profile is the source of truth once it exists: players can
 * choose a nickname and avatar that differ from their Google account. Fall
 * back to the auth record for accounts created before that profile was read.
 */
export async function loadUserProfile(user: User): Promise<ProfileDetails> {
  const fallback = {
    displayName: displayNameFor(user),
    photoURL: user.photoURL ?? null,
  };

  try {
    const snapshot = await getDoc(doc(db, "users", user.uid));
    if (!snapshot.exists()) return fallback;

    const data = snapshot.data();
    const displayName =
      typeof data.displayName === "string" && data.displayName.trim()
        ? data.displayName.trim()
        : fallback.displayName;
    const photoURL =
      data.photoURL === null
        ? null
        : typeof data.photoURL === "string"
          ? data.photoURL
          : fallback.photoURL;

    return { displayName, photoURL };
  } catch (error) {
    console.warn("Could not load the player's profile", error);
    return fallback;
  }
}

/**
 * Creates the user's profile document on first sign-in. Later sign-ins only
 * refresh the email: displayName and photoURL belong to the player after that,
 * so an edited profile is never overwritten by the auth provider's values.
 */
export async function ensureUserProfile(user: User) {
  if (!user.email) {
    throw new Error("This account has no email address attached.");
  }

  const ref = doc(db, "users", user.uid);
  const snapshot = await getDoc(ref);

  if (!snapshot.exists()) {
    await setDoc(ref, {
      displayName: displayNameFor(user),
      email: user.email,
      photoURL: user.photoURL ?? null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return;
  }

  const data = snapshot.data();
  const refresh: Record<string, unknown> = {
    email: user.email,
    updatedAt: serverTimestamp(),
  };

  // Repair profiles created before the player-owned fields existed.
  if (typeof data.displayName !== "string") {
    refresh.displayName = displayNameFor(user);
  }
  if (!("photoURL" in data)) {
    refresh.photoURL = user.photoURL ?? null;
  }

  await updateDoc(ref, refresh);
}
