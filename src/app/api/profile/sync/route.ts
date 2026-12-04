import { NextResponse, type NextRequest } from "next/server";
import {
  FieldPath,
  FieldValue,
  type DocumentData,
  type Firestore,
} from "firebase-admin/firestore";

import {
  getAdminApp,
  getAdminAuth,
  getAdminDb,
} from "@/lib/firebase/admin";

// Keep these in sync with the avatar cap in firestore.rules. Profiles are
// written by the owner under rules; the Admin SDK bypasses them here, so the
// route validates the stored values again before copying them anywhere.
const MIN_NAME_CHARS = 2;
const MAX_NAME_CHARS = 32;
const MAX_AVATAR_CHARS = 12_000;

function fail(status: number, error: string) {
  return NextResponse.json({ error }, { status });
}

function rosterEntry(data: DocumentData | undefined, uid: string) {
  const confirmed = (data?.confirmed ?? {}) as Record<string, unknown>;
  const waiting = (data?.waiting ?? {}) as Record<string, unknown>;

  if (confirmed[uid]) return "confirmed" as const;
  if (waiting[uid]) return "waiting" as const;
  return null;
}

function entryValue(value: unknown) {
  return (value ?? {}) as { displayName?: unknown; photoURL?: unknown };
}

async function syncGuildLobbies(
  adminDb: Firestore,
  guildId: string,
  uid: string,
  displayName: string,
  photoURL: string | null,
) {
  const memberSnap = await adminDb
    .doc(`guilds/${guildId}/members/${uid}`)
    .get();

  if (!memberSnap.exists) {
    return 0;
  }

  const lobbySnap = await adminDb
    .collection(`guilds/${guildId}/lobbies`)
    .where("status", "==", "open")
    .get();

  let updated = 0;

  await Promise.all(
    lobbySnap.docs.map(async (lobby) => {
      const data = lobby.data();
      const map = rosterEntry(data, uid);

      if (!map) return;

      const current = entryValue(data[map]?.[uid]);

      if (
        current.displayName === displayName &&
        (current.photoURL ?? null) === photoURL
      ) {
        return;
      }

      // Only the caller's own roster entry changes; every other field on the
      // lobby stays exactly as it was.
      await lobby.ref.update(
        new FieldPath(map, uid, "displayName"),
        displayName,
        new FieldPath(map, uid, "photoURL"),
        photoURL,
        "updatedAt",
        FieldValue.serverTimestamp(),
      );

      updated += 1;
    }),
  );

  return updated;
}

/**
 * Refreshes a player's own snapshots in open lobby rosters after they change
 * their nickname or avatar. Lobby updates are deliberately not part of the
 * client rules: adding that clause pushes late lobby update checks over
 * Firestore's per-request expression limit. Membership is verified for every
 * guild before anything is written.
 */
export async function POST(request: NextRequest) {
  let adminAuth: ReturnType<typeof getAdminAuth>;
  let adminDb: Firestore;

  try {
    getAdminApp();
    adminAuth = getAdminAuth();
    adminDb = getAdminDb();
  } catch (error) {
    console.error("Profile sync: Firebase Admin is not configured", error);
    return fail(503, "Profile sync is not configured.");
  }

  const authorization = request.headers.get("authorization");
  const idToken = authorization?.startsWith("Bearer ")
    ? authorization.slice("Bearer ".length)
    : null;

  if (!idToken) {
    return fail(401, "Sign in again to update your profile.");
  }

  let uid: string;

  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    uid = decoded.uid;
  } catch (error) {
    console.error("Profile sync: invalid ID token", error);
    return fail(401, "Sign in again to update your profile.");
  }

  let profileSnap;

  try {
    profileSnap = await adminDb.doc(`users/${uid}`).get();
  } catch (error) {
    console.error("Profile sync: profile lookup failed", error);
    return fail(500, "Could not read your profile.");
  }

  if (!profileSnap.exists) {
    return fail(409, "Finish your profile before syncing it.");
  }

  const profile = profileSnap.data() ?? {};
  const displayName =
    typeof profile.displayName === "string" ? profile.displayName.trim() : "";
  const photoURL =
    typeof profile.photoURL === "string" ? profile.photoURL : null;

  if (
    displayName.length < MIN_NAME_CHARS ||
    displayName.length > MAX_NAME_CHARS
  ) {
    return fail(400, "The nickname in your profile is not valid.");
  }

  if (photoURL !== null && photoURL.length > MAX_AVATAR_CHARS) {
    return fail(400, "The picture in your profile is too large.");
  }

  let guilds;

  try {
    guilds = await adminDb.collection(`users/${uid}/guilds`).get();
  } catch (error) {
    console.error("Profile sync: guild list lookup failed", error);
    return fail(500, "Could not read your guilds.");
  }

  let updatedLobbies = 0;
  let failedGuilds = 0;
  let checkedGuilds = 0;

  for (const guild of guilds.docs) {
    checkedGuilds += 1;

    try {
      updatedLobbies += await syncGuildLobbies(
        adminDb,
        guild.id,
        uid,
        displayName,
        photoURL,
      );
    } catch (error) {
      failedGuilds += 1;
      console.error(`Profile sync: guild ${guild.id} failed`, error);
    }
  }

  return NextResponse.json({
    guilds: checkedGuilds,
    lobbies: updatedLobbies,
    failures: failedGuilds,
  });
}
