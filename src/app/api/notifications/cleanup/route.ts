import { NextResponse, type NextRequest } from "next/server";
import type { DocumentReference } from "firebase-admin/firestore";
import { z } from "zod";

import {
  getAdminApp,
  getAdminAuth,
  getAdminDb,
} from "@/lib/firebase/admin";

const idSchema = z
  .string()
  .min(1)
  .max(200)
  .regex(/^[^/]+$/, "Invalid document id.");

const requestSchema = z.object({
  guildId: idSchema,
  lobbyId: idSchema,
});

function fail(status: number, error: string) {
  return NextResponse.json({ error }, { status });
}

type AdminDb = ReturnType<typeof getAdminDb>;

/**
 * Finds every inbox entry for one lobby. The collection-group query needs the
 * COLLECTION_GROUP index from firestore.indexes.json; until that is deployed,
 * fall back to querying each current guild member's inbox. The fallback misses
 * people who left the guild after being notified; the index path catches them.
 */
async function inboxRefsForLobby(
  adminDb: AdminDb,
  guildId: string,
  lobbyId: string,
) {
  try {
    const snapshot = await adminDb
      .collectionGroup("notifications")
      .where("lobbyId", "==", lobbyId)
      .get();

    return snapshot.docs
      .filter((entry) => entry.data().guildId === guildId)
      .map((entry) => entry.ref);
  } catch (error) {
    console.warn(
      "Notification cleanup: collection-group query unavailable, using the guild roster",
      error instanceof Error ? error.message : error,
    );
  }

  let members;
  try {
    members = await adminDb.collection(`guilds/${guildId}/members`).get();
  } catch (error) {
    console.error("Notification cleanup: roster lookup failed", error);
    throw error;
  }

  const refs: DocumentReference[] = [];

  for (const member of members.docs) {
    try {
      const snapshot = await adminDb
        .collection("users")
        .doc(member.id)
        .collection("notifications")
        .where("lobbyId", "==", lobbyId)
        .get();

      for (const entry of snapshot.docs) {
        if (entry.data().guildId === guildId) {
          refs.push(entry.ref);
        }
      }
    } catch (error) {
      console.warn(
        `Notification cleanup: could not read the inbox for ${member.id}`,
        error,
      );
    }
  }

  return refs;
}

/**
 * Removes every player's inbox entry for a closed lobby. The client calls this
 * after deleting the lobby document, so the missing lobby is the proof that no
 * new notification can be written for it.
 */
export async function POST(request: NextRequest) {
  let adminAuth: ReturnType<typeof getAdminAuth>;
  let adminDb: ReturnType<typeof getAdminDb>;

  try {
    getAdminApp();
    adminAuth = getAdminAuth();
    adminDb = getAdminDb();
  } catch (error) {
    console.error("Notification cleanup: Admin is not configured", error);
    return fail(503, "Push server is not configured.");
  }

  const authorization = request.headers.get("authorization");
  const idToken = authorization?.startsWith("Bearer ")
    ? authorization.slice("Bearer ".length)
    : null;

  if (!idToken) {
    return fail(401, "Sign in again to clean up notifications.");
  }

  let uid: string;

  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    uid = decoded.uid;
  } catch (error) {
    console.error("Notification cleanup: invalid ID token", error);
    return fail(401, "Sign in again to clean up notifications.");
  }

  let body: z.infer<typeof requestSchema>;

  try {
    body = requestSchema.parse(await request.json());
  } catch {
    return fail(400, "Invalid cleanup request.");
  }

  const guildRef = adminDb.doc(`guilds/${body.guildId}`);
  const lobbyRef = adminDb.doc(
    `guilds/${body.guildId}/lobbies/${body.lobbyId}`,
  );
  const memberRef = adminDb.doc(`guilds/${body.guildId}/members/${uid}`);

  let guildSnap;
  let lobbySnap;
  let memberSnap;

  try {
    [guildSnap, lobbySnap, memberSnap] = await Promise.all([
      guildRef.get(),
      lobbyRef.get(),
      memberRef.get(),
    ]);
  } catch (error) {
    console.error("Notification cleanup: Firestore lookup failed", error);
    return fail(500, "Could not check that lobby.");
  }

  if (!guildSnap.exists) {
    // A deleted guild has no members left to authorize against. Any leftover
    // entries are harmless to remove and point at pages that no longer exist.
    if (lobbySnap.exists) {
      return fail(409, "That lobby is still open.");
    }
  } else {
    if (!memberSnap.exists) {
      return fail(403, "You are not a member of this guild.");
    }

    if (lobbySnap.exists) {
      return fail(409, "Close the lobby before removing its notifications.");
    }
  }

  let refs: Awaited<ReturnType<typeof inboxRefsForLobby>>;

  try {
    refs = await inboxRefsForLobby(adminDb, body.guildId, body.lobbyId);
  } catch (error) {
    console.error("Notification cleanup: could not find inbox entries", error);
    return fail(500, "Could not find the lobby's notifications.");
  }

  try {
    for (let start = 0; start < refs.length; start += 450) {
      const batch = adminDb.batch();

      for (const ref of refs.slice(start, start + 450)) {
        batch.delete(ref);
      }

      await batch.commit();
    }
  } catch (error) {
    console.error("Notification cleanup: batch delete failed", error);
    return fail(500, "Could not remove the lobby's notifications.");
  }

  return NextResponse.json({ deleted: refs.length });
}
