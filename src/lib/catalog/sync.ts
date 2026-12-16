/**
 * Copies one store's catalog from KodeOne into Postgres.
 *
 *  1. GET /me: the key must open this store (slug and tenant id match).
 *  2. GET /categories → upsert, hide categories that disappeared.
 *  3. GET /products, every page up to total_pages → upsert, hide products that disappeared.
 *  4. GET /products/{id} for new, changed and variant products → variants, images,
 *     and the image_url / price_from values (the list can disagree with the detail;
 *     when the detail has no photo at all, the list's photo is kept).
 *
 * Safety: an empty or sharply shrunken product list does not hide products; the run
 * fails instead, so an API glitch cannot empty the website.
 */
import { and, desc, eq, gt, notInArray, sql, type SQL } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";

import type { Db } from "@/db";
import { categories, images, products, stores, syncRuns, variants } from "@/db/schema";
import { KodeOneAuthError, KodeOneError, type KodeOneStats } from "@/lib/kodeone/client";
import type {
  KodeOneCategory,
  KodeOneMe,
  KodeOneProduct,
  KodeOneProductDetail,
} from "@/lib/kodeone/types";
import { slugify, uniqueSlug } from "@/lib/slug";

/** The part of KodeOneClient the sync needs; lets tests use an in-memory catalog. */
export type CatalogSource = {
  me(): Promise<KodeOneMe>;
  categories(): Promise<KodeOneCategory[]>;
  allProducts(): Promise<{ items: KodeOneProduct[]; pages: number; total: number }>;
  product(id: string): Promise<KodeOneProductDetail | null>;
  readonly stats?: KodeOneStats;
};

export type SyncOptions = {
  /** Fetch the detail of every product, not only new/changed/variant ones. */
  fullDetail?: boolean;
  /** Refuse to hide more than this share of active products in one run. */
  maxDeactivateRatio?: number;
  /** A run still "running" after this long is considered dead. */
  staleRunMs?: number;
  now?: () => Date;
};

export type SyncResult = {
  store: string;
  runId: string;
  status: "success" | "failed" | "skipped";
  pages: number;
  productsSeen: number;
  productsUpserted: number;
  productsDeactivated: number;
  detailsFetched: number;
  requests: number;
  rateLimited: number;
  durationMs: number;
  error?: string;
  errorStatus?: number | null;
  /** True when the failure needs a person (revoked key, wrong key). */
  needsAttention?: boolean;
};

export class SyncAbortedError extends Error {
  constructor(
    message: string,
    readonly needsAttention = true,
  ) {
    super(message);
    this.name = "SyncAbortedError";
  }
}

type Store = typeof stores.$inferSelect;

const CHUNK = 200;

function excluded(column: PgColumn): SQL {
  return sql.raw(`excluded."${column.name}"`);
}

function chunks<T>(items: T[], size = CHUNK): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

const normaliseUnit = (unit: string) => unit.trim().toLowerCase() || "pcs";

export async function syncStore(
  db: Db,
  store: Store,
  source: CatalogSource,
  opts: SyncOptions = {},
): Promise<SyncResult> {
  const now = opts.now ?? (() => new Date());
  const started = now();
  const staleRunMs = opts.staleRunMs ?? 30 * 60_000;

  const running = await db
    .select({ id: syncRuns.id })
    .from(syncRuns)
    .where(
      and(
        eq(syncRuns.storeId, store.id),
        eq(syncRuns.kind, "catalog"),
        eq(syncRuns.status, "running"),
        gt(syncRuns.startedAt, new Date(started.getTime() - staleRunMs)),
      ),
    )
    .limit(1);
  const empty = {
    pages: 0,
    productsSeen: 0,
    productsUpserted: 0,
    productsDeactivated: 0,
    detailsFetched: 0,
    requests: 0,
    rateLimited: 0,
  };
  if (running.length) {
    return {
      store: store.slug,
      runId: running[0].id,
      status: "skipped",
      ...empty,
      durationMs: 0,
      error: "Sinkron lain untuk cabang ini masih berjalan",
    };
  }

  const [run] = await db
    .insert(syncRuns)
    .values({ storeId: store.id, kind: "catalog", startedAt: started })
    .returning({ id: syncRuns.id });

  const counts = { ...empty };
  const baseRequests = source.stats?.requests ?? 0;
  const baseRateLimited = source.stats?.rateLimited ?? 0;

  try {
    await checkTenant(db, store, await source.me());
    const categoryIds = await syncCategories(db, store, await source.categories(), started);

    const list = await source.allProducts();
    counts.pages = list.pages;
    counts.productsSeen = list.items.length;
    if (list.items.length !== list.total) {
      throw new SyncAbortedError(
        `Daftar produk tidak lengkap: ${list.items.length} dari ${list.total}`,
        false,
      );
    }

    const needDetail = await upsertProducts(db, store, list.items, categoryIds, started, opts);
    counts.productsUpserted = list.items.length;
    counts.productsDeactivated = await deactivateMissing(
      db,
      store,
      list.items.map((p) => p.id),
      opts.maxDeactivateRatio ?? 0.5,
    );

    const listImage = new Map(list.items.map((p) => [p.id, p.image_url]));
    for (const kodeoneId of needDetail) {
      const detail = await source.product(kodeoneId);
      counts.detailsFetched += 1;
      if (detail) {
        await saveDetail(db, store, detail, categoryIds, now(), listImage.get(kodeoneId) ?? "");
      } else {
        // Answered 404 between the list and the detail call: the store deactivated it.
        await db
          .update(products)
          .set({ isActive: false })
          .where(and(eq(products.storeId, store.id), eq(products.kodeoneId, kodeoneId)));
        counts.productsDeactivated += 1;
      }
    }

    return await finish(
      db,
      run.id,
      store,
      started,
      now(),
      counts,
      source,
      baseRequests,
      baseRateLimited,
    );
  } catch (err) {
    return await finish(
      db,
      run.id,
      store,
      started,
      now(),
      counts,
      source,
      baseRequests,
      baseRateLimited,
      err,
    );
  }
}

async function finish(
  db: Db,
  runId: string,
  store: Store,
  started: Date,
  finished: Date,
  counts: Omit<SyncResult, "store" | "runId" | "status" | "durationMs">,
  source: CatalogSource,
  baseRequests: number,
  baseRateLimited: number,
  err?: unknown,
): Promise<SyncResult> {
  const requests = (source.stats?.requests ?? 0) - baseRequests;
  const rateLimited = (source.stats?.rateLimited ?? 0) - baseRateLimited;
  const errorStatus = err instanceof KodeOneError ? err.status : null;
  const needsAttention =
    err instanceof KodeOneAuthError || (err instanceof SyncAbortedError && err.needsAttention);
  const error = err ? (err instanceof Error ? err.message : String(err)) : undefined;

  await db
    .update(syncRuns)
    .set({
      status: err ? "failed" : "success",
      finishedAt: finished,
      ...counts,
      requests,
      rateLimited,
      errorStatus,
      error: error ?? null,
    })
    .where(eq(syncRuns.id, runId));

  return {
    store: store.slug,
    runId,
    status: err ? "failed" : "success",
    ...counts,
    requests,
    rateLimited,
    durationMs: finished.getTime() - started.getTime(),
    ...(err ? { error, errorStatus, needsAttention } : {}),
  };
}

async function checkTenant(db: Db, store: Store, me: KodeOneMe): Promise<void> {
  if (me.tenant.slug !== store.slug) {
    throw new SyncAbortedError(
      `Kunci ${store.apiKeyEnv} membuka toko "${me.tenant.slug}", bukan "${store.slug}"`,
    );
  }
  if (store.kodeoneTenantId && store.kodeoneTenantId !== me.tenant.id) {
    throw new SyncAbortedError(`Tenant KodeOne untuk ${store.slug} berubah; periksa kuncinya`);
  }
  if (!me.key.scopes.includes("catalog:read")) {
    throw new SyncAbortedError(`Kunci ${store.apiKeyEnv} tidak punya scope catalog:read`);
  }
  if (!store.kodeoneTenantId) {
    await db.update(stores).set({ kodeoneTenantId: me.tenant.id }).where(eq(stores.id, store.id));
  }
}

/** Returns KodeOne category id → local id. */
async function syncCategories(
  db: Db,
  store: Store,
  remote: KodeOneCategory[],
  seenAt: Date,
): Promise<Map<string, string>> {
  const existing = await db
    .select({ id: categories.id, kodeoneId: categories.kodeoneId, slug: categories.slug })
    .from(categories)
    .where(eq(categories.storeId, store.id));
  const byKodeone = new Map(existing.map((c) => [c.kodeoneId, c]));
  const taken = new Set(existing.map((c) => c.slug));

  const rows = remote.map((c) => ({
    storeId: store.id,
    kodeoneId: c.id,
    name: c.name.trim(),
    slug: byKodeone.get(c.id)?.slug ?? uniqueSlug(slugify(c.name), taken, "kategori"),
    isActive: true,
    lastSeenAt: seenAt,
  }));

  const ids = new Map<string, string>();
  for (const part of chunks(rows)) {
    const saved = await db
      .insert(categories)
      .values(part)
      .onConflictDoUpdate({
        target: [categories.storeId, categories.kodeoneId],
        set: {
          name: excluded(categories.name),
          isActive: true,
          lastSeenAt: excluded(categories.lastSeenAt),
          updatedAt: seenAt,
        },
      })
      .returning({ id: categories.id, kodeoneId: categories.kodeoneId });
    for (const c of saved) ids.set(c.kodeoneId, c.id);
  }

  const seen = remote.map((c) => c.id);
  await db
    .update(categories)
    .set({ isActive: false })
    .where(
      and(
        eq(categories.storeId, store.id),
        eq(categories.isActive, true),
        seen.length ? notInArray(categories.kodeoneId, seen) : undefined,
      ),
    );
  return ids;
}

function productColumns(
  p: KodeOneProduct | KodeOneProductDetail,
  categoryIds: Map<string, string>,
) {
  return {
    sku: p.sku.trim(),
    barcode: p.barcode.trim(),
    name: p.name.trim(),
    description: p.description,
    categoryId: p.category ? (categoryIds.get(p.category.id) ?? null) : null,
    price: p.price,
    onlinePrice: p.online_price,
    unit: normaliseUnit(p.unit),
    weightGrams: p.weight_grams || null,
    minOrderQty: Math.max(p.min_order_qty ?? 1, 1),
    stockQty: Math.max(p.stock_qty, 0),
    inStock: p.in_stock,
    availableOnline: p.available_online,
    hasVariants: p.has_variants,
    variantCount: p.variant_count,
    kodeoneCreatedAt: new Date(p.created_at),
    kodeoneUpdatedAt: new Date(p.updated_at),
  };
}

/** Columns refreshed from the list on every run (image_url and price_from come from the detail). */
const LIST_COLUMNS = [
  "sku",
  "barcode",
  "name",
  "description",
  "categoryId",
  "price",
  "onlinePrice",
  "unit",
  "weightGrams",
  "minOrderQty",
  "stockQty",
  "inStock",
  "availableOnline",
  "hasVariants",
  "variantCount",
  "kodeoneCreatedAt",
  "kodeoneUpdatedAt",
] as const satisfies ReadonlyArray<keyof ReturnType<typeof productColumns>>;

/** Upserts the list rows; returns the KodeOne ids whose detail must be fetched. */
async function upsertProducts(
  db: Db,
  store: Store,
  items: KodeOneProduct[],
  categoryIds: Map<string, string>,
  seenAt: Date,
  opts: SyncOptions,
): Promise<string[]> {
  const existing = await db
    .select({
      kodeoneId: products.kodeoneId,
      slug: products.slug,
      kodeoneUpdatedAt: products.kodeoneUpdatedAt,
      detailSyncedAt: products.detailSyncedAt,
      isActive: products.isActive,
    })
    .from(products)
    .where(eq(products.storeId, store.id));
  const byKodeone = new Map(existing.map((p) => [p.kodeoneId, p]));
  const taken = new Set(existing.map((p) => p.slug));

  const needDetail: string[] = [];
  const rows = items.map((p) => {
    const prev = byKodeone.get(p.id);
    if (
      opts.fullDetail ||
      !prev ||
      !prev.detailSyncedAt ||
      !prev.isActive ||
      p.has_variants ||
      prev.kodeoneUpdatedAt.getTime() !== new Date(p.updated_at).getTime()
    ) {
      needDetail.push(p.id);
    }
    return {
      storeId: store.id,
      kodeoneId: p.id,
      slug: prev?.slug ?? uniqueSlug(slugify(`${p.name} ${p.sku}`), taken, "produk"),
      ...productColumns(p, categoryIds),
      // Provisional until the detail arrives; never overwritten from the list on update.
      imageUrl: p.image_url,
      priceFrom: p.price_from,
      isActive: true,
      lastSeenAt: seenAt,
    };
  });

  const set: Record<string, SQL | Date | boolean> = {
    isActive: true,
    lastSeenAt: seenAt,
    updatedAt: seenAt,
  };
  for (const key of LIST_COLUMNS) set[key] = excluded(products[key]);

  for (const part of chunks(rows)) {
    await db
      .insert(products)
      .values(part)
      .onConflictDoUpdate({ target: [products.storeId, products.kodeoneId], set });
  }
  return needDetail;
}

async function deactivateMissing(
  db: Db,
  store: Store,
  seenIds: string[],
  maxRatio: number,
): Promise<number> {
  const [{ active }] = await db
    .select({ active: sql<number>`count(*)::int` })
    .from(products)
    .where(and(eq(products.storeId, store.id), eq(products.isActive, true)));

  const missingWhere = and(
    eq(products.storeId, store.id),
    eq(products.isActive, true),
    seenIds.length ? notInArray(products.kodeoneId, seenIds) : undefined,
  );
  const [{ missing }] = await db
    .select({ missing: sql<number>`count(*)::int` })
    .from(products)
    .where(missingWhere);

  if (missing === 0) return 0;
  if (seenIds.length === 0 || missing / active > maxRatio) {
    throw new SyncAbortedError(
      `Menolak menyembunyikan ${missing} dari ${active} produk aktif sekaligus; periksa API KodeOne`,
    );
  }
  await db.update(products).set({ isActive: false }).where(missingWhere);
  return missing;
}

async function saveDetail(
  db: Db,
  store: Pick<Store, "id">,
  d: KodeOneProductDetail,
  categoryIds: Map<string, string>,
  at: Date,
  listImageUrl: string,
): Promise<void> {
  await db.transaction(async (tx) => {
    const [product] = await tx
      .update(products)
      .set({
        ...productColumns(d, categoryIds),
        // Detail wins; some products have a photo in the list but none in the detail.
        imageUrl: d.image_url || listImageUrl,
        priceFrom: d.price_from,
        isActive: true,
        detailSyncedAt: at,
        stockCheckedAt: at,
      })
      .where(and(eq(products.storeId, store.id), eq(products.kodeoneId, d.id)))
      .returning({ id: products.id });
    if (!product) return;

    // Variants: the API only sends active ones, so anything else is removed.
    const variantIds = new Map<string, string>();
    if (d.variants.length) {
      const saved = await tx
        .insert(variants)
        .values(
          d.variants.map((v, position) => ({
            productId: product.id,
            kodeoneId: v.id,
            name: v.name.trim(),
            sku: v.sku.trim(),
            barcode: v.barcode.trim(),
            price: v.price,
            onlinePrice: v.online_price,
            stockQty: Math.max(v.stock_qty, 0),
            inStock: v.in_stock,
            weightGrams: v.weight_grams || null,
            values: v.values,
            position,
            isActive: true,
          })),
        )
        .onConflictDoUpdate({
          target: [variants.productId, variants.kodeoneId],
          set: {
            name: excluded(variants.name),
            sku: excluded(variants.sku),
            barcode: excluded(variants.barcode),
            price: excluded(variants.price),
            onlinePrice: excluded(variants.onlinePrice),
            stockQty: excluded(variants.stockQty),
            inStock: excluded(variants.inStock),
            weightGrams: excluded(variants.weightGrams),
            values: excluded(variants.values),
            position: excluded(variants.position),
            isActive: true,
            updatedAt: at,
          },
        })
        .returning({ id: variants.id, kodeoneId: variants.kodeoneId });
      for (const v of saved) variantIds.set(v.kodeoneId, v.id);
    }
    await tx
      .delete(variants)
      .where(
        and(
          eq(variants.productId, product.id),
          variantIds.size ? notInArray(variants.kodeoneId, [...variantIds.keys()]) : undefined,
        ),
      );

    // Images: product-level first, then each colour's photos.
    const all = new Map<
      string,
      { url: string; isPrimary: boolean; order: number; variantKodeone: string | null }
    >();
    for (const img of d.images) {
      all.set(img.id, {
        url: img.url,
        isPrimary: img.is_primary,
        order: img.order,
        variantKodeone: null,
      });
    }
    for (const v of d.variants) {
      for (const img of v.images) {
        if (!all.has(img.id)) {
          all.set(img.id, {
            url: img.url,
            isPrimary: img.is_primary,
            order: img.order,
            variantKodeone: v.id,
          });
        }
      }
    }
    if (all.size) {
      await tx
        .insert(images)
        .values(
          [...all].map(([kodeoneId, img], position) => ({
            productId: product.id,
            variantId: img.variantKodeone ? (variantIds.get(img.variantKodeone) ?? null) : null,
            kodeoneId,
            url: img.url,
            isPrimary: img.isPrimary,
            position: img.variantKodeone ? 1000 + position : img.order,
          })),
        )
        .onConflictDoUpdate({
          target: [images.productId, images.kodeoneId],
          set: {
            variantId: excluded(images.variantId),
            url: excluded(images.url),
            isPrimary: excluded(images.isPrimary),
            position: excluded(images.position),
            updatedAt: at,
          },
        });
    }
    await tx
      .delete(images)
      .where(
        and(
          eq(images.productId, product.id),
          all.size ? notInArray(images.kodeoneId, [...all.keys()]) : undefined,
        ),
      );
  });
}

/** Latest catalog run per store, for the status endpoint. */
/**
 * Re-reads one product from KodeOne and saves it like the sync does (stock, variants,
 * photos). Used for the live stock check on the product page. A 404 hides the product.
 */
export async function refreshProduct(
  db: Db,
  store: Pick<Store, "id">,
  source: Pick<CatalogSource, "product">,
  kodeoneId: string,
  at = new Date(),
): Promise<"updated" | "gone"> {
  const where = and(eq(products.storeId, store.id), eq(products.kodeoneId, kodeoneId));
  const detail = await source.product(kodeoneId);
  if (!detail) {
    await db.update(products).set({ isActive: false, stockCheckedAt: at }).where(where);
    return "gone";
  }
  const [current] = await db.select({ imageUrl: products.imageUrl }).from(products).where(where);
  const known = await db
    .select({ id: categories.id, kodeoneId: categories.kodeoneId })
    .from(categories)
    .where(eq(categories.storeId, store.id));
  await saveDetail(
    db,
    store,
    detail,
    new Map(known.map((c) => [c.kodeoneId, c.id])),
    at,
    current?.imageUrl ?? "",
  );
  return "updated";
}

export async function latestRuns(db: Db) {
  const all = await db.select().from(stores).where(eq(stores.isActive, true));
  const out = [];
  for (const s of all) {
    const [last] = await db
      .select()
      .from(syncRuns)
      .where(and(eq(syncRuns.storeId, s.id), eq(syncRuns.kind, "catalog")))
      .orderBy(desc(syncRuns.startedAt))
      .limit(1);
    const [lastOk] = await db
      .select({ finishedAt: syncRuns.finishedAt })
      .from(syncRuns)
      .where(
        and(
          eq(syncRuns.storeId, s.id),
          eq(syncRuns.kind, "catalog"),
          eq(syncRuns.status, "success"),
        ),
      )
      .orderBy(desc(syncRuns.startedAt))
      .limit(1);
    const [{ active }] = await db
      .select({ active: sql<number>`count(*)::int` })
      .from(products)
      .where(and(eq(products.storeId, s.id), eq(products.isActive, true)));
    out.push({
      store: s.slug,
      activeProducts: active,
      lastSuccessAt: lastOk?.finishedAt ?? null,
      lastRun: last ?? null,
    });
  }
  return out;
}
