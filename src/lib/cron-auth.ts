import { timingSafeEqual } from "node:crypto";

import { getEnv } from "@/env";

/**
 * Checks `Authorization: Bearer <CRON_SECRET>` (the header Vercel Cron sends).
 * Returns a Response to send back when the request is not allowed, or null when it is.
 */
export function rejectUnlessCron(request: Request): Response | null {
  const secret = getEnv().CRON_SECRET;
  if (!secret)
    return Response.json({ ok: false, error: "CRON_SECRET belum diatur" }, { status: 503 });

  const given = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return Response.json({ ok: false, error: "Tidak diizinkan" }, { status: 401 });
  }
  return null;
}
