/** Runs the catalog sync for every active store (or one), with per-store keys from env. */
import { and, eq } from "drizzle-orm";

import { getDb } from "@/db";
import { stores } from "@/db/schema";
import { getEnv, kodeoneKey } from "@/env";
import { sendAlert } from "@/lib/alert";
import { KodeOneClient } from "@/lib/kodeone/client";

import { syncStore, type SyncOptions, type SyncResult } from "./sync";

export type RunOptions = SyncOptions & { storeSlug?: string; rpm?: number };

export async function runCatalogSync(opts: RunOptions = {}): Promise<SyncResult[]> {
  const env = getEnv();
  const db = getDb();
  const targets = await db
    .select()
    .from(stores)
    .where(
      and(eq(stores.isActive, true), opts.storeSlug ? eq(stores.slug, opts.storeSlug) : undefined),
    );
  if (opts.storeSlug && targets.length === 0) {
    throw new Error(`Cabang "${opts.storeSlug}" tidak ada atau tidak aktif`);
  }

  const results: SyncResult[] = [];
  for (const store of targets) {
    const key = kodeoneKey.safeParse(process.env[store.apiKeyEnv]);
    if (!env.KODEONE_BASE_URL || !key.success) {
      const error = !env.KODEONE_BASE_URL
        ? "KODEONE_BASE_URL belum diisi"
        : `${store.apiKeyEnv} belum diisi atau formatnya salah`;
      await sendAlert(`Sinkron ${store.slug} tidak jalan: ${error}`);
      results.push(notRun(store.slug, error));
      continue;
    }

    const client = new KodeOneClient({
      baseUrl: env.KODEONE_BASE_URL,
      apiKey: key.data,
      rpm: opts.rpm ?? env.SYNC_RPM,
    });
    const result = await syncStore(db, store, client, opts);
    results.push(result);

    if (result.status === "failed") {
      await sendAlert(
        `Sinkron katalog ${store.slug} gagal${result.errorStatus ? ` (HTTP ${result.errorStatus})` : ""}: ` +
          `${result.error}${result.needsAttention ? " — perlu tindakan, sinkron cabang ini berhenti." : ""}`,
      );
    }
  }
  return results;
}

function notRun(store: string, error: string): SyncResult {
  return {
    store,
    runId: "",
    status: "failed",
    pages: 0,
    productsSeen: 0,
    productsUpserted: 0,
    productsDeactivated: 0,
    detailsFetched: 0,
    requests: 0,
    rateLimited: 0,
    durationMs: 0,
    error,
    needsAttention: true,
  };
}
