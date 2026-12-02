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

/**
 * Creates the user's profile document on first sign-in, then keeps the
 * mutable fields fresh on later sign-ins.
 */
export async function ensureUserProfile(user: User) {
  if (!user.email) {
    throw new Error("This account has no email address attached.");
  }

  const ref = doc(db, "users", user.uid);
  const snapshot = await getDoc(ref);

  const profile = {
    displayName: displayNameFor(user),
    email: user.email,
    photoURL: user.photoURL ?? null,
    updatedAt: serverTimestamp(),
  };

  if (!snapshot.exists()) {
    await setDoc(ref, { ...profile, createdAt: serverTimestamp() });
    return;
  }

  await updateDoc(ref, profile);
}
