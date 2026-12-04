"use client";

import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";

import { db } from "@/lib/firebase/client";
import type { ProfileDetails } from "@/lib/firebase/users";

export function useUserProfile(userId: string | undefined) {
  const [profile, setProfile] = useState<ProfileDetails | null>(null);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!userId) return;

    const unsubscribe = onSnapshot(
      doc(db, "users", userId),
      (snapshot) => {
        if (!snapshot.exists()) {
          setProfile(null);
        } else {
          const data = snapshot.data();

          setProfile({
            displayName:
              typeof data.displayName === "string"
                ? data.displayName
                : "Player",
            photoURL:
              typeof data.photoURL === "string" ? data.photoURL : null,
          });
        }

        setLoadedFor(userId);
        setError(null);
      },
      (snapshotError) => {
        console.error("Could not load your profile", snapshotError);
        setProfile(null);
        setLoadedFor(userId);
        setError("Could not load your profile.");
      },
    );

    return unsubscribe;
  }, [userId]);

  return {
    profile: loadedFor === userId ? profile : null,
    loading: Boolean(userId) && loadedFor !== userId,
    error: loadedFor === userId ? error : null,
  };
}
