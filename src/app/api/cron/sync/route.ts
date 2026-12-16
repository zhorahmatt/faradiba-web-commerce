import { runCatalogSync } from "@/lib/catalog/run";
import { rejectUnlessCron } from "@/lib/cron-auth";

/**
 * Catalog sync for all branches, called by the scheduler every 15 minutes with
 * `Authorization: Bearer $CRON_SECRET`. The first full sync is long: run `npm run sync` instead.
 */
export const maxDuration = 300;

export async function GET(request: Request) {
  const rejected = rejectUnlessCron(request);
  if (rejected) return rejected;

  const results = await runCatalogSync();
  const ok = results.every((r) => r.status !== "failed");
  return Response.json({ ok, results }, { status: ok ? 200 : 500 });
}
