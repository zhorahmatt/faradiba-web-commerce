/**
 * Live stock for the product page: when the stored stock is older than a minute, ask
 * KodeOne for the product once and save it. Bounded so visitors cannot spend the branch's
 * API quota (120/min, shared with the sync): at most LIVE_PER_MINUTE checks per branch,
 * one request per product at a time, short timeout, no retries. On any problem the page
 * shows the stored stock.
 */
import { eq } from "drizzle-orm";

import { getDb } from "@/db";
import { stores } from "@/db/schema";
import { getEnv, kodeoneKey } from "@/env";
import { refreshProduct } from "@/lib/catalog/sync";
import { KodeOneAuthError, KodeOneClient } from "@/lib/kodeone/client";

export const FRESH_MS = 60_000;
export const LIVE_PER_MINUTE = 20;
const TIMEOUT_MS = 3_000;

export type LiveStockResult = "fresh" | "refreshed" | "gone" | "skipped" | "failed";

const recent = new Map<string, number[]>();
const inflight = new Map<string, Promise<LiveStockResult>>();

/** Sliding one-minute window per branch. Exported for tests. */
export function takeSlot(tenant: string, now: number, limit = LIVE_PER_MINUTE): boolean {
  const window = (recent.get(tenant) ?? []).filter((t) => now - t < 60_000);
  if (window.length >= limit) {
    recent.set(tenant, window);
    return false;
  }
  window.push(now);
  recent.set(tenant, window);
  return true;
}

export function resetLiveStockState() {
  recent.clear();
  inflight.clear();
}

export async function refreshStockIfStale(
  tenant: string,
  product: { kodeoneId: string; stockCheckedAt: Date | null },
  now = Date.now(),
): Promise<LiveStockResult> {
  if (product.stockCheckedAt && now - product.stockCheckedAt.getTime() < FRESH_MS) return "fresh";

  const key = `${tenant}:${product.kodeoneId}`;
  const running = inflight.get(key);
  if (running) return running;
  if (!takeSlot(tenant, now)) return "skipped";

  const job = run(tenant, product.kodeoneId).finally(() => inflight.delete(key));
  inflight.set(key, job);
  return job;
}

async function run(tenant: string, kodeoneId: string): Promise<LiveStockResult> {
  try {
    const env = getEnv();
    const db = getDb();
    const [store] = await db.select().from(stores).where(eq(stores.slug, tenant));
    const key = kodeoneKey.safeParse(store ? process.env[store.apiKeyEnv] : undefined);
    if (!store || !env.KODEONE_BASE_URL || !key.success) return "skipped";

    const client = new KodeOneClient({
      baseUrl: env.KODEONE_BASE_URL,
      apiKey: key.data,
      rpm: 120,
      timeoutMs: TIMEOUT_MS,
      serverRetryDelaysMs: [],
      maxRateLimitRetries: 0,
    });
    const outcome = await refreshProduct(db, store, client, kodeoneId);
    return outcome === "gone" ? "gone" : "refreshed";
  } catch (err) {
    // A revoked key is reported by the sync alerts; here it only means "show stored stock".
    if (!(err instanceof KodeOneAuthError)) {
      console.warn(`[live-stock] ${tenant} ${kodeoneId}: ${String(err)}`);
    }
    return "failed";
  }
}
