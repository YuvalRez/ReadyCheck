import type { NextRequest } from "next/server";

/**
 * Minimal liveness check with no Firebase imports. If this route works but
 * /api/notifications/status does not, the problem is the Admin SDK bundle
 * rather than the Vercel project or routing.
 */
export async function GET(request: NextRequest) {
  return Response.json({
    ok: true,
    node: process.version,
    path: request.nextUrl.pathname,
    time: new Date().toISOString(),
  });
}
