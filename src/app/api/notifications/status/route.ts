import { connection, NextResponse } from "next/server";

import { adminConfigStatus, getAdminDb } from "@/lib/firebase/admin";

/**
 * Secret-free health check for the push server. Use it to tell a broken
 * service-account value apart from a Firestore or FCM failure without digging
 * through function logs.
 */
export async function GET() {
  // Never let the build prerender this route: Admin initialization must only
  // run for a real request with production environment variables present.
  await connection();

  const config = adminConfigStatus();

  if (!config.ok) {
    return NextResponse.json(config, { status: 503 });
  }

  try {
    await getAdminDb().doc("guilds/readycheck-healthcheck").get();
  } catch (error) {
    return NextResponse.json(
      {
        ...config,
        ok: false,
        error:
          error instanceof Error ? error.message : "Firestore read failed.",
      },
      { status: 503 },
    );
  }

  return NextResponse.json({ ...config, firestore: "ok" });
}
