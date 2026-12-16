import { getDb } from "@/db";
import { latestRuns } from "@/lib/catalog/sync";
import { rejectUnlessCron } from "@/lib/cron-auth";

/** Last catalog sync per branch, for monitoring. Same secret as the sync endpoint. */
export async function GET(request: Request) {
  const rejected = rejectUnlessCron(request);
  if (rejected) return rejected;
  return Response.json({ ok: true, stores: await latestRuns(getDb()) });
}
