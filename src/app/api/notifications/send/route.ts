import { NextResponse, type NextRequest } from "next/server";
import {
  FieldValue,
  Timestamp,
  type DocumentReference,
  type Firestore,
} from "firebase-admin/firestore";
import { getMessaging } from "firebase-admin/messaging";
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
  type: z.enum(["nudge", "notice", "lobby"]),
  targetId: idSchema.optional(),
});

type Device = {
  ref: DocumentReference;
  token: string;
};

function fail(status: number, error: string) {
  return NextResponse.json({ error }, { status });
}

async function guildRecipients(
  db: Firestore,
  guildId: string,
  excludeUid: string,
) {
  const memberSnapshot = await db
    .collection(`guilds/${guildId}/members`)
    .get();

  return memberSnapshot.docs
    .map((entry) => entry.id)
    .filter((memberId) => memberId !== excludeUid);
}

export async function POST(request: NextRequest) {
  let adminApp: ReturnType<typeof getAdminApp>;
  let adminAuth: ReturnType<typeof getAdminAuth>;
  let adminDb: Firestore;

  try {
    adminApp = getAdminApp();
    adminAuth = getAdminAuth();
    adminDb = getAdminDb();
  } catch (error) {
    console.error("Push send: Firebase Admin is not configured", error);
    const reason =
      error instanceof Error && error.message
        ? error.message
        : "Unknown configuration error.";

    return fail(503, `Push server is not configured: ${reason}`);
  }

  const authorization = request.headers.get("authorization");
  const idToken = authorization?.startsWith("Bearer ")
    ? authorization.slice("Bearer ".length)
    : null;

  if (!idToken) {
    return fail(401, "Sign in again to send notifications.");
  }

  let uid: string;

  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    uid = decoded.uid;
  } catch (error) {
    console.error("Push send: invalid ID token", error);
    return fail(401, "Sign in again to send notifications.");
  }

  let body: z.infer<typeof requestSchema>;

  try {
    body = requestSchema.parse(await request.json());
  } catch {
    return fail(400, "Invalid notification request.");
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
    console.error("Push send: Firestore lookup failed", error);
    return fail(
      500,
      "Push server could not access Firestore. Check Firebase Admin credentials.",
    );
  }

  if (!guildSnap.exists || !lobbySnap.exists) {
    return fail(404, "That lobby no longer exists.");
  }

  if (!memberSnap.exists) {
    return fail(403, "You are not a member of this guild.");
  }

  const guild = guildSnap.data() ?? {};
  const lobby = lobbySnap.data() ?? {};
  const member = memberSnap.data() ?? {};

  const role = typeof member.role === "string" ? member.role : "";
  const isManager =
    role === "owner" || role === "admin" || lobby.hostId === uid;

  if (!isManager) {
    return fail(403, "Only the host or a guild admin can send this notification.");
  }

  if (body.type === "lobby" && lobby.hostId !== uid) {
    return fail(403, "Only the host can announce a new lobby.");
  }

  if (lobby.status !== "open") {
    return fail(409, "This lobby is already closed.");
  }

  const confirmed = (lobby.confirmed ?? {}) as Record<string, unknown>;
  const gameName =
    typeof lobby.gameName === "string" ? lobby.gameName : "this lobby";
  const guildName =
    typeof guild.name === "string" ? guild.name : "your guild";
  const actorName =
    typeof member.displayName === "string" ? member.displayName : "A teammate";

  let sourceRef: DocumentReference | null = null;
  let recipients: string[];
  let title: string;
  let bodyText: string;
  let targetId: string | null = null;
  let tag: string;
  let sourceMillis: number;

  if (body.type === "lobby") {
    const createdAt = lobby.createdAt as Timestamp | undefined;
    const announcedAt = lobby.createdNotifiedAt as Timestamp | undefined;

    if (!createdAt) {
      return fail(409, "The lobby is still being created. Try again.");
    }

    if (announcedAt && announcedAt.toMillis() >= createdAt.toMillis()) {
      return fail(409, "That lobby was already announced.");
    }

    if (Date.now() - createdAt.toMillis() > 2 * 60 * 1000) {
      return fail(409, "That lobby is no longer new.");
    }

    recipients = await guildRecipients(adminDb, body.guildId, uid);
    sourceMillis = createdAt.toMillis();
    title = `New ${gameName} lobby`;
    bodyText = `${actorName} is looking for players in ${guildName}.`;
    tag = `lobby-${body.lobbyId}`;
  } else {
    if (body.type === "nudge") {
      const target = body.targetId;

      if (!target) {
        return fail(400, "Choose a player to nudge.");
      }

      if (target === uid) {
        return fail(400, "You cannot nudge yourself.");
      }

      if (!(target in confirmed)) {
        return fail(400, "That player is not in the confirmed roster.");
      }

      targetId = target;
      sourceRef = adminDb.doc(
        `guilds/${body.guildId}/lobbies/${body.lobbyId}/nudges/${target}`,
      );
      recipients = [target];
      title = `${actorName} is waiting on Discord`;
      bodyText = `Join ${gameName} now.`;
      tag = `nudge-${body.lobbyId}-${target}`;
    } else {
      sourceRef = adminDb.doc(
        `guilds/${body.guildId}/lobbies/${body.lobbyId}/notices/latest`,
      );
      recipients = await guildRecipients(adminDb, body.guildId, uid);

      const slotCount = typeof lobby.slotCount === "number" ? lobby.slotCount : 0;
      const openSlots = Math.max(0, slotCount - Object.keys(confirmed).length);
      title =
        openSlots > 0
          ? `${gameName} is looking for ${openSlots} more`
          : `Room notice for ${gameName}`;
      bodyText =
        openSlots > 0
          ? `${actorName} is still looking for players in ${guildName}.`
          : `${actorName} pinged ${guildName} about ${gameName}.`;
      tag = `notice-${body.lobbyId}`;
    }

    // Only send after the client transaction that recorded the nudge or
    // notice. This stops the route from being used as a general-purpose push
    // endpoint (the lobby announcement above is tied to the lobby document).
    const sourceSnap = await sourceRef.get();

    if (!sourceSnap.exists) {
      return fail(409, "The notification was not recorded. Try again.");
    }

    const source = sourceSnap.data() ?? {};
    const at = source.at as Timestamp | undefined;
    const pushedAt = source.pushedAt as Timestamp | undefined;

    if (
      source.by !== uid ||
      !at ||
      Date.now() - at.toMillis() > 2 * 60 * 1000
    ) {
      return fail(409, "That notification has expired. Try again.");
    }

    if (pushedAt && pushedAt.toMillis() >= at.toMillis()) {
      return fail(409, "That notification was already sent.");
    }

    sourceMillis = at.toMillis();
  }

  const url = `/guilds/${body.guildId}/lobbies/${body.lobbyId}`;
  const notificationId =
    body.type === "lobby"
      ? `lobby-${body.lobbyId}-${sourceMillis}`
      : `${body.type}-${body.lobbyId}-${targetId ?? "room"}-${sourceMillis}`;

  // Write the in-app inbox entries even when nobody has a push token, so the
  // history is complete on every device. A lobby announcement can reach more
  // members than one Firestore batch allows, so write in chunks.
  try {
    for (let start = 0; start < recipients.length; start += 400) {
      const inboxBatch = adminDb.batch();

      for (const recipient of recipients.slice(start, start + 400)) {
        inboxBatch.set(
          adminDb
            .collection("users")
            .doc(recipient)
            .collection("notifications")
            .doc(notificationId),
          {
            type: body.type,
            title,
            body: bodyText,
            url,
            guildId: body.guildId,
            guildName,
            lobbyId: body.lobbyId,
            lobbyName: gameName,
            actorId: uid,
            actorName,
            read: false,
            createdAt: FieldValue.serverTimestamp(),
          },
        );
      }

      await inboxBatch.commit();
    }
  } catch (error) {
    console.error("Push send: could not write inbox notifications", error);
    return fail(500, "Could not save inbox notifications.");
  }

  const deviceSnapshots = await Promise.all(
    recipients.map((recipient) =>
      adminDb.collection("devices").where("uid", "==", recipient).get(),
    ),
  );

  const devices: Device[] = [];

  for (const snapshot of deviceSnapshots) {
    for (const entry of snapshot.docs) {
      const token = entry.data().token;

      if (typeof token === "string" && token.length > 0) {
        devices.push({ ref: entry.ref, token });
      }
    }
  }

  const tokens = Array.from(new Set(devices.map((device) => device.token)));
  const refsByToken = new Map<string, DocumentReference[]>();

  for (const device of devices) {
    const refs = refsByToken.get(device.token) ?? [];
    refs.push(device.ref);
    refsByToken.set(device.token, refs);
  }

  let sent = 0;
  let failed = 0;

  if (tokens.length > 0) {
    const messaging = getMessaging(adminApp);
    const absoluteUrl = new URL(url, request.nextUrl.origin).toString();

    try {
      for (let start = 0; start < tokens.length; start += 500) {
        const chunk = tokens.slice(start, start + 500);
        const response = await messaging.sendEachForMulticast({
          tokens: chunk,
          notification: {
            title,
            body: bodyText,
          },
          data: {
            type: body.type,
            guildId: body.guildId,
            lobbyId: body.lobbyId,
            url,
          },
          webpush: {
            headers: {
              Urgency: "high",
            },
            fcmOptions: {
              link: absoluteUrl,
            },
            notification: {
              // Re-alert when a newer nudge, notice, or lobby replaces an
              // older one on the same device.
              tag,
              renotify: true,
            },
          },
        });

        sent += response.successCount;
        failed += response.failureCount;

        const staleRefs: DocumentReference[] = [];

        response.responses.forEach((result, index) => {
          if (result.success) return;

          const code = result.error?.code;

          if (
            code === "messaging/registration-token-not-registered" ||
            code === "messaging/invalid-registration-token"
          ) {
            staleRefs.push(...(refsByToken.get(chunk[index]) ?? []));
          }
        });

        if (staleRefs.length > 0) {
          const cleanup = adminDb.batch();

          for (const ref of staleRefs) {
            cleanup.delete(ref);
          }

          await cleanup.commit().catch((error) => {
            console.error("Push send: could not remove stale tokens", error);
          });
        }
      }
    } catch (error) {
      console.error("Push send: FCM request failed", error);
      return fail(500, "Could not send the push notification.");
    }
  }

  // Mark the source write as delivered so a retry cannot create a second
  // notification for the same nudge, room notice, or new lobby.
  if (body.type === "lobby") {
    await lobbyRef
      .update({ createdNotifiedAt: FieldValue.serverTimestamp() })
      .catch((error) => {
        console.error("Push send: could not mark the lobby as announced", error);
      });
  } else if (sourceRef) {
    await sourceRef
      .update({ pushedAt: FieldValue.serverTimestamp() })
      .catch((error) => {
        console.error("Push send: could not mark the source as pushed", error);
      });
  }

  return NextResponse.json({
    recipients: recipients.length,
    devices: tokens.length,
    sent,
    failed,
  });
}
