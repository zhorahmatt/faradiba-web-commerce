import type { MetadataRoute } from "next";
import { connection } from "next/server";

import { BRANCHES } from "@/lib/branches";
import { getSitemapEntries } from "@/lib/storefront/data";
import { siteUrl } from "@/lib/site";

/** Built per request from the database (cached hourly), so `next build` needs no catalog. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const base = siteUrl();
  const at = (path: string) => new URL(path, base).toString();
  const entries: MetadataRoute.Sitemap = [];
  for (const branch of BRANCHES) {
    const { products, categories } = await getSitemapEntries(branch.tenant);
    entries.push(
      { url: at(`/${branch.code}`), changeFrequency: "daily", priority: 1 },
      { url: at(`/${branch.code}/produk`), changeFrequency: "daily", priority: 0.8 },
      ...categories.map((slug) => ({
        url: at(`/${branch.code}/kategori/${slug}`),
        changeFrequency: "daily" as const,
        priority: 0.7,
      })),
      ...products.map((p) => ({
        url: at(`/${branch.code}/produk/${p.slug}`),
        lastModified: p.updatedAt,
        changeFrequency: "daily" as const,
        priority: 0.6,
      })),
    );
  }
  return entries;
}
