/**
 * Cached catalog reads for pages. Every entry is tagged with its branch so the sync
 * endpoint can refresh a branch right after it changes (`revalidateTag`); otherwise
 * entries refresh in the background every 5 minutes. Stock shown from here can lag the
 * till by up to one sync interval; the product page checks it live (see live-stock.ts).
 */
import { cacheLife, cacheTag } from "next/cache";

import { getDb } from "@/db";

import * as q from "./queries";

export const catalogTag = (tenant: string) => `catalog:${tenant}`;

const CATALOG_LIFE = { stale: 60, revalidate: 300, expire: 86_400 };

function mark(tenant: string) {
  cacheLife(CATALOG_LIFE);
  cacheTag(catalogTag(tenant));
}

export async function getStore(tenant: string) {
  "use cache";
  mark(tenant);
  return q.getStoreByTenant(getDb(), tenant);
}

/** Store id for a branch, or null when the branch is not in the database yet. */
async function storeId(tenant: string) {
  return (await getStore(tenant))?.id ?? null;
}

export async function getCategories(tenant: string) {
  "use cache";
  mark(tenant);
  const id = await storeId(tenant);
  return id ? q.listCategories(getDb(), id) : [];
}

export async function getCategory(tenant: string, slug: string) {
  "use cache";
  mark(tenant);
  const id = await storeId(tenant);
  return id ? q.getCategory(getDb(), id, slug) : null;
}

export async function getProducts(tenant: string, opts: q.ListOptions) {
  "use cache";
  mark(tenant);
  const id = await storeId(tenant);
  return id ? q.listProducts(getDb(), id, opts) : { items: [], total: 0, page: 1, pageCount: 1 };
}

export async function getFeatured(
  tenant: string,
  opts: { categoryId?: string; limit?: number; excludeId?: string } = {},
) {
  "use cache";
  mark(tenant);
  const id = await storeId(tenant);
  return id ? q.listFeatured(getDb(), id, opts) : [];
}

export async function search(tenant: string, query: string) {
  "use cache";
  mark(tenant);
  const id = await storeId(tenant);
  return id ? q.searchProducts(getDb(), id, query) : [];
}

export async function getProduct(tenant: string, slug: string) {
  "use cache";
  mark(tenant);
  const id = await storeId(tenant);
  return id ? q.getProduct(getDb(), id, slug) : null;
}

/** Uncached read for the live stock panel, after a possible refresh from KodeOne. */
export async function getProductFresh(tenant: string, slug: string) {
  const store = await q.getStoreByTenant(getDb(), tenant);
  return store ? q.getProduct(getDb(), store.id, slug) : null;
}

export async function getSitemapEntries(tenant: string) {
  "use cache";
  cacheLife("hours");
  cacheTag(catalogTag(tenant));
  const id = await storeId(tenant);
  return id ? q.listSitemapEntries(getDb(), id) : { products: [], categories: [] };
}
