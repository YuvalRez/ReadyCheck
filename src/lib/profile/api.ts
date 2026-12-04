import "client-only";

import { updateProfile, type User } from "firebase/auth";
import {
  collection,
  doc,
  FieldPath,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from "firebase/firestore";

import { db } from "@/lib/firebase/client";
import { ensureUserProfile } from "@/lib/firebase/users";

export class ProfileError extends Error {}

export type ProfileUpdate = {
  displayName: string;
  photoURL: string | null;
};

// Avatars are resized in the browser and stored as a small data URL, so custom
// pictures work without enabling Cloud Storage (or its billing requirements).
// Keep each copy tiny: a lobby stores one for every player on its roster, and
// a Firestore document must stay under 1 MiB even at the 50-player waitlist
// limit.
const MAX_SOURCE_BYTES = 8 * 1024 * 1024;
const MAX_AVATAR_CHARS = 12_000;
const AVATAR_SIZE = 96;

/**
 * Saves the player-owned profile fields, then refreshes the copies that other
 * players already loaded: guild member lists and open lobby rosters.
 */
export async function updateUserProfile(user: User, input: ProfileUpdate) {
  const displayName = input.displayName.trim();
  const photoURL = input.photoURL;

  await ensureUserProfile(user);

  // Keep the auth record in sync so future joins and lobby events use the new
  // nickname even before they read the Firestore profile.
  await updateProfile(user, { displayName });

  await updateDoc(doc(db, "users", user.uid), {
    displayName,
    photoURL,
    updatedAt: serverTimestamp(),
  });

  await propagateProfile(user.uid, displayName, photoURL);
}

async function propagateProfile(
  uid: string,
  displayName: string,
  photoURL: string | null,
) {
  const guilds = await getDocs(collection(db, "users", uid, "guilds"));

  await Promise.allSettled(
    guilds.docs.map((guild) =>
      syncGuildProfile(guild.id, uid, displayName, photoURL),
    ),
  );
}

async function syncGuildProfile(
  guildId: string,
  uid: string,
  displayName: string,
  photoURL: string | null,
) {
  try {
    await updateDoc(doc(db, "guilds", guildId, "members", uid), {
      displayName,
      photoURL,
    });
  } catch (error) {
    console.warn(`Could not update the profile in guild ${guildId}`, error);
  }

  try {
    const lobbies = await getDocs(
      query(
        collection(db, "guilds", guildId, "lobbies"),
        where("status", "==", "open"),
      ),
    );

    await Promise.allSettled(
      lobbies.docs.map(async (lobby) => {
        const data = lobby.data();
        const confirmed = (data.confirmed ?? {}) as Record<
          string,
          { displayName?: unknown; photoURL?: unknown }
        >;
        const waiting = (data.waiting ?? {}) as Record<
          string,
          { displayName?: unknown; photoURL?: unknown }
        >;

        const map = confirmed[uid] ? "confirmed" : waiting[uid] ? "waiting" : null;
        if (!map) return;

        const current = (map === "confirmed" ? confirmed : waiting)[uid]!;
        if (
          current.displayName === displayName &&
          (current.photoURL ?? null) === photoURL
        ) {
          return;
        }

        // Rules allow one roster entry (the caller's own) to change. Nested
        // field paths keep the rest of the lobby document untouched.
        await updateDoc(
          lobby.ref,
          new FieldPath(map, uid, "displayName"),
          displayName,
          new FieldPath(map, uid, "photoURL"),
          photoURL,
          "updatedAt",
          serverTimestamp(),
        );
      }),
    );
  } catch (error) {
    console.warn(`Could not update lobbies in guild ${guildId}`, error);
  }
}

/**
 * Crops the chosen image to a square, downsizes it, and returns a compact JPEG
 * data URL. The smallest useful variant is used so the profile stays well
 * under Firestore's document limit even when every roster stores a copy.
 */
export async function avatarDataUrl(file: File) {
  if (!file.type.startsWith("image/")) {
    throw new ProfileError("Choose an image file.");
  }

  if (file.size > MAX_SOURCE_BYTES) {
    throw new ProfileError("That image is too large. Pick one under 8 MB.");
  }

  const url = URL.createObjectURL(file);

  try {
    const image = new Image();
    image.decoding = "async";

    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () =>
        reject(new ProfileError("Could not read that image."));
      image.src = url;
    });

    for (const size of [AVATAR_SIZE, 80, 64]) {
      for (const quality of [0.8, 0.65, 0.5]) {
        const dataUrl = renderAvatar(image, size, quality);

        if (dataUrl.length <= MAX_AVATAR_CHARS) {
          return dataUrl;
        }
      }
    }

    throw new ProfileError("That image is too detailed. Try a smaller one.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

function renderAvatar(image: HTMLImageElement, size: number, quality: number) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;

  const context = canvas.getContext("2d");
  if (!context) {
    throw new ProfileError("This browser could not prepare the image.");
  }

  // JPEG has no alpha channel, so fill first instead of turning transparency
  // black against the app's near-black background.
  context.fillStyle = "#0b0f17";
  context.fillRect(0, 0, size, size);

  const scale = Math.max(
    size / image.naturalWidth,
    size / image.naturalHeight,
  );
  const width = image.naturalWidth * scale;
  const height = image.naturalHeight * scale;

  context.drawImage(
    image,
    (size - width) / 2,
    (size - height) / 2,
    width,
    height,
  );

  return canvas.toDataURL("image/jpeg", quality);
}
