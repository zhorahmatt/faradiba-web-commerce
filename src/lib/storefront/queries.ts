/**
 * Read queries for the storefront. Plain functions over a `Db` so they can be tested
 * against Postgres; `data.ts` wraps them in the Next.js cache.
 *
 * A product is shown when it is active (still in the KodeOne list) and the store marked it
 * `available_online` (decision K3). Out-of-stock products stay visible but sort last (K5).
 */
import { and, asc, desc, eq, ilike, or, sql, type SQL } from "drizzle-orm";

import type { Db } from "@/db";
import { categories, images, products, stores, variants } from "@/db/schema";

export const PAGE_SIZE = 24;
export const SORTS = ["terbaru", "termurah", "termahal"] as const;
export type SortKey = (typeof SORTS)[number];

const visible = (storeId: string) =>
  and(
    eq(products.storeId, storeId),
    eq(products.isActive, true),
    eq(products.availableOnline, true),
  );

/**
 * Cheapest / dearest price a customer pays, over active variants when there are any.
 * Written with explicit table names: inside a correlated subquery an unqualified "id"
 * would bind to the variants table.
 */
const variantPrice = (fn: "min" | "max") =>
  sql<number>`coalesce(
    (select ${sql.raw(fn)}(coalesce(v.online_price, v.price))
       from variants v
      where v.product_id = "products"."id" and v.is_active),
    coalesce("products"."online_price", "products"."price")
  )`.mapWith(Number);

const priceMin = variantPrice("min");
const priceMax = variantPrice("max");

const cardColumns = {
  id: products.id,
  slug: products.slug,
  name: products.name,
  imageUrl: products.imageUrl,
  inStock: products.inStock,
  hasVariants: products.hasVariants,
  variantCount: products.variantCount,
  priceMin,
  priceMax,
};

export type ProductCard = {
  id: string;
  slug: string;
  name: string;
  imageUrl: string;
  inStock: boolean;
  hasVariants: boolean;
  variantCount: number;
  priceMin: number;
  priceMax: number;
};

export type StoreSummary = {
  id: string;
  slug: string;
  name: string;
  whatsappNumber: string | null;
};

export async function getStoreByTenant(db: Db, tenant: string): Promise<StoreSummary | null> {
  const [row] = await db
    .select({
      id: stores.id,
      slug: stores.slug,
      name: stores.name,
      whatsappNumber: stores.whatsappNumber,
    })
    .from(stores)
    .where(and(eq(stores.slug, tenant), eq(stores.isActive, true)));
  return row ?? null;
}

export type CategorySummary = { id: string; name: string; slug: string; count: number };

/** Categories that have at least one visible product, biggest first. */
export async function listCategories(db: Db, storeId: string): Promise<CategorySummary[]> {
  const count = sql<number>`count(${products.id})`.mapWith(Number);
  return db
    .select({ id: categories.id, name: categories.name, slug: categories.slug, count })
    .from(categories)
    .innerJoin(products, and(eq(products.categoryId, categories.id), visible(storeId)))
    .where(and(eq(categories.storeId, storeId), eq(categories.isActive, true)))
    .groupBy(categories.id)
    .orderBy(desc(count), asc(categories.name));
}

export async function getCategory(
  db: Db,
  storeId: string,
  slug: string,
): Promise<{ id: string; name: string; slug: string } | null> {
  const [row] = await db
    .select({ id: categories.id, name: categories.name, slug: categories.slug })
    .from(categories)
    .where(
      and(
        eq(categories.storeId, storeId),
        eq(categories.slug, slug),
        eq(categories.isActive, true),
      ),
    );
  return row ?? null;
}

export type ListOptions = {
  categoryId?: string;
  inStockOnly?: boolean;
  sort?: SortKey;
  page?: number;
};

export type ProductPageResult = {
  items: ProductCard[];
  total: number;
  page: number;
  pageCount: number;
};

export async function listProducts(
  db: Db,
  storeId: string,
  opts: ListOptions = {},
): Promise<ProductPageResult> {
  const where = and(
    visible(storeId),
    opts.categoryId ? eq(products.categoryId, opts.categoryId) : undefined,
    opts.inStockOnly ? eq(products.inStock, true) : undefined,
  );
  const [{ total }] = await db
    .select({ total: sql<number>`count(*)`.mapWith(Number) })
    .from(products)
    .where(where);
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(Math.max(1, Math.trunc(opts.page ?? 1)), pageCount);

  const sortOrder: SQL[] =
    opts.sort === "termurah"
      ? [asc(priceMin)]
      : opts.sort === "termahal"
        ? [desc(priceMin)]
        : [desc(products.kodeoneCreatedAt)];

  const items = await db
    .select(cardColumns)
    .from(products)
    .where(where)
    .orderBy(desc(products.inStock), ...sortOrder, asc(products.id))
    .limit(PAGE_SIZE)
    .offset((page - 1) * PAGE_SIZE);

  return { items, total, page, pageCount };
}

/**
 * Newest products for the home page rails. Photographed, in-stock products first so the
 * first screen is not a row of placeholders; the full listing keeps the store's order.
 */
export async function listFeatured(
  db: Db,
  storeId: string,
  opts: { categoryId?: string; limit?: number; excludeId?: string } = {},
): Promise<ProductCard[]> {
  return db
    .select(cardColumns)
    .from(products)
    .where(
      and(
        visible(storeId),
        opts.categoryId ? eq(products.categoryId, opts.categoryId) : undefined,
        opts.excludeId ? sql`${products.id} <> ${opts.excludeId}` : undefined,
      ),
    )
    .orderBy(
      desc(products.inStock),
      desc(sql`${products.imageUrl} <> ''`),
      desc(products.kodeoneCreatedAt),
      asc(products.id),
    )
    .limit(opts.limit ?? 12);
}

/** Escape LIKE wildcards in user input. */
const likeEscape = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

export const SEARCH_MIN_LENGTH = 2;
export const SEARCH_MAX_LENGTH = 60;

/**
 * Every word must match the name, the SKU or a colour; names tolerate light typos
 * ("mukna" finds "MUKENA") through pg_trgm word similarity. Exact phrase first, then
 * in-stock products, then the closest names.
 */
export async function searchProducts(
  db: Db,
  storeId: string,
  rawQuery: string,
  limit = 48,
): Promise<ProductCard[]> {
  const q = rawQuery.trim().replace(/\s+/g, " ").slice(0, SEARCH_MAX_LENGTH);
  if (q.length < SEARCH_MIN_LENGTH) return [];
  const words = [...new Set(q.toLowerCase().split(" "))]
    .filter((w) => w.length >= SEARCH_MIN_LENGTH)
    .slice(0, 5);
  if (words.length === 0) return [];

  const wordMatches = words.map((w) => {
    const contains = `%${likeEscape(w)}%`;
    return or(
      ilike(products.name, contains),
      ilike(products.sku, `${likeEscape(w)}%`),
      sql`word_similarity(${w}, ${products.name}) >= 0.4`,
      sql`exists (
        select 1 from variants v
         where v.product_id = "products"."id" and v.is_active and v.name ilike ${contains}
      )`,
    );
  });
  const score = sql.join(
    words.map((w) => sql`word_similarity(${w}, ${products.name})`),
    sql` + `,
  );

  return db
    .select(cardColumns)
    .from(products)
    .where(and(visible(storeId), ...wordMatches))
    .orderBy(
      desc(sql`${products.name} ilike ${`%${likeEscape(q)}%`}`),
      desc(products.inStock),
      desc(score),
      desc(products.kodeoneCreatedAt),
    )
    .limit(limit);
}

export type ProductDetail = {
  id: string;
  kodeoneId: string;
  slug: string;
  name: string;
  sku: string;
  description: string;
  price: number;
  onlinePrice: number | null;
  unit: string;
  weightGrams: number | null;
  minOrderQty: number;
  stockQty: number;
  inStock: boolean;
  hasVariants: boolean;
  imageUrl: string;
  stockCheckedAt: Date | null;
  category: { id: string; name: string; slug: string } | null;
  images: { id: string; url: string; variantId: string | null }[];
  variants: {
    id: string;
    name: string;
    price: number;
    onlinePrice: number | null;
    stockQty: number;
    inStock: boolean;
  }[];
};

export async function getProduct(
  db: Db,
  storeId: string,
  slug: string,
): Promise<ProductDetail | null> {
  const [row] = await db
    .select({
      id: products.id,
      kodeoneId: products.kodeoneId,
      slug: products.slug,
      name: products.name,
      sku: products.sku,
      description: products.description,
      price: products.price,
      onlinePrice: products.onlinePrice,
      unit: products.unit,
      weightGrams: products.weightGrams,
      minOrderQty: products.minOrderQty,
      stockQty: products.stockQty,
      inStock: products.inStock,
      hasVariants: products.hasVariants,
      imageUrl: products.imageUrl,
      stockCheckedAt: products.stockCheckedAt,
      categoryId: categories.id,
      categoryName: categories.name,
      categorySlug: categories.slug,
    })
    .from(products)
    .leftJoin(categories, eq(categories.id, products.categoryId))
    .where(and(visible(storeId), eq(products.slug, slug)));
  if (!row) return null;

  const [variantRows, imageRows] = await Promise.all([
    db
      .select({
        id: variants.id,
        name: variants.name,
        price: variants.price,
        onlinePrice: variants.onlinePrice,
        stockQty: variants.stockQty,
        inStock: variants.inStock,
      })
      .from(variants)
      .where(and(eq(variants.productId, row.id), eq(variants.isActive, true)))
      .orderBy(asc(variants.position), asc(variants.name)),
    db
      .select({ id: images.id, url: images.url, variantId: images.variantId })
      .from(images)
      .where(eq(images.productId, row.id))
      .orderBy(desc(images.isPrimary), asc(images.position), asc(images.id)),
  ]);

  const { categoryId, categoryName, categorySlug, ...product } = row;
  return {
    ...product,
    category:
      categoryId && categoryName && categorySlug
        ? { id: categoryId, name: categoryName, slug: categorySlug }
        : null,
    variants: variantRows,
    images: imageRows,
  };
}

/** Every visible product and category URL part, for the sitemap. */
export async function listSitemapEntries(db: Db, storeId: string) {
  const [productRows, categoryRows] = await Promise.all([
    db
      .select({ slug: products.slug, updatedAt: products.updatedAt })
      .from(products)
      .where(visible(storeId)),
    listCategories(db, storeId),
  ]);
  return { products: productRows, categories: categoryRows.map((c) => c.slug) };
}
