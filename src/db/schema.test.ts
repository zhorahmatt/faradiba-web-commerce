/**
 * Integration test against a real Postgres (DATABASE_URL_TEST). Skipped when it is not set.
 * Recreates the public schema, so never point it at a database with real data.
 */
import { randomUUID } from "node:crypto";

import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { eq } from "drizzle-orm";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import * as schema from "./schema";

const url = process.env.DATABASE_URL_TEST;

describe.skipIf(!url)("skema database", () => {
  const pool = new Pool({ connectionString: url });
  const db = drizzle({ client: pool, schema });
  let pusat: string;
  let adhi: string;

  beforeAll(async () => {
    await pool.query(
      "DROP SCHEMA IF EXISTS public CASCADE; DROP SCHEMA IF EXISTS drizzle CASCADE; CREATE SCHEMA public;",
    );
    await migrate(db, { migrationsFolder: "./drizzle" });
    const rows = await db
      .insert(schema.stores)
      .values([
        { slug: "faradiba", name: "Pusat", apiKeyEnv: "KODEONE_KEY_PUSAT" },
        { slug: "faradiba-adhiyaksa", name: "Adhiyaksa", apiKeyEnv: "KODEONE_KEY_ADHIYAKSA" },
      ])
      .returning({ id: schema.stores.id });
    [pusat, adhi] = rows.map((r) => r.id);
  });

  afterAll(() => pool.end());

  const product = (storeId: string, kodeoneId: string, slug: string) => ({
    storeId,
    kodeoneId,
    slug,
    sku: "M16",
    name: "MUKENA SAHARA",
    price: 100000,
    kodeoneCreatedAt: new Date("2026-10-09T19:50:00+08:00"),
    kodeoneUpdatedAt: new Date("2026-10-11T16:54:12+08:00"),
  });

  const pusatProductId = randomUUID();

  it("SKU sama boleh ada di dua cabang dengan id KodeOne berbeda", async () => {
    await db
      .insert(schema.products)
      .values([
        product(pusat, pusatProductId, "mukena-sahara"),
        product(adhi, randomUUID(), "mukena-sahara"),
      ]);
    const rows = await db.select().from(schema.products).where(eq(schema.products.sku, "M16"));
    expect(rows).toHaveLength(2);
  });

  it("id KodeOne unik per cabang", async () => {
    await expect(
      db.insert(schema.products).values(product(pusat, pusatProductId, "slug-lain")),
    ).rejects.toThrow();
  });

  it("menghapus produk ikut menghapus varian dan fotonya", async () => {
    const [p] = await db
      .insert(schema.products)
      .values(product(pusat, randomUUID(), "sarung"))
      .returning({ id: schema.products.id });
    const [v] = await db
      .insert(schema.variants)
      .values({
        productId: p.id,
        kodeoneId: randomUUID(),
        name: "ABU BUNGA",
        price: 100000,
        values: [{ type: "WARNA", value: "ABU BUNGA" }],
      })
      .returning({ id: schema.variants.id });
    await db.insert(schema.images).values({
      productId: p.id,
      variantId: v.id,
      kodeoneId: randomUUID(),
      url: "https://example.test/a.webp",
    });

    await db.delete(schema.products).where(eq(schema.products.id, p.id));

    expect(
      await db.select().from(schema.variants).where(eq(schema.variants.productId, p.id)),
    ).toEqual([]);
    expect(await db.select().from(schema.images).where(eq(schema.images.productId, p.id))).toEqual(
      [],
    );
  });
});
