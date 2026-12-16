/**
 * Catalog sync from the command line.
 *
 *   npm run sync                      all branches
 *   npm run sync -- --store faradiba  one branch
 *   npm run sync -- --full            fetch the detail of every product (first sync / repair)
 *   npm run sync -- --rpm 100         requests per minute (quota 120 per key)
 */
import "./load-env";

import { parseArgs } from "node:util";

import { closeDb } from "@/db";
import { runCatalogSync } from "@/lib/catalog/run";

const { values } = parseArgs({
  options: {
    store: { type: "string" },
    full: { type: "boolean", default: false },
    rpm: { type: "string" },
  },
});

async function main() {
  const results = await runCatalogSync({
    storeSlug: values.store,
    fullDetail: values.full,
    rpm: values.rpm ? Number(values.rpm) : undefined,
  });
  console.table(
    results.map((r) => ({
      cabang: r.store,
      status: r.status,
      halaman: r.pages,
      produk: r.productsSeen,
      disembunyikan: r.productsDeactivated,
      detail: r.detailsFetched,
      permintaan: r.requests,
      "429": r.rateLimited,
      detik: Math.round(r.durationMs / 1000),
      galat: r.error ?? "",
    })),
  );
  if (results.some((r) => r.status === "failed")) process.exitCode = 1;
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(closeDb);
