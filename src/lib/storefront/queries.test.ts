import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { Db } from "@/db";
import { stores } from "@/db/schema";
import { syncStore } from "@/lib/catalog/sync";
import { detailFixture, productFixture, variantFixture } from "@/lib/kodeone/fixtures";
import { freshTestDb, testDbUrl } from "@/test/db";
import { FakeCatalog } from "@/test/fake-catalog";

import {
  PAGE_SIZE,
  getCategory,
  getProduct,
  getStoreByTenant,
  listCategories,
  listFeatured,
  listProducts,
  searchProducts,
} from "./queries";

describe.skipIf(!testDbUrl)("storefront queries", () => {
  let db: Db;
  let close: () => Promise<void>;
  let storeId: string;
  const mukena = { id: randomUUID(), name: "MUKENA" };
  const gamis = { id: randomUUID(), name: "GAMIS" };
  const empty = { id: randomUUID(), name: "SARUNG" };

  const product = (o: Parameters<typeof productFixture>[0]) => productFixture({ ...o });

  beforeAll(async () => {
    ({ db, close } = await freshTestDb());
    const [store] = await db
      .insert(stores)
      .values({ slug: "faradiba", name: "Faradiba Pusat", apiKeyEnv: "KODEONE_KEY_PUSAT" })
      .returning();
    storeId = store.id;

    const api = new FakeCatalog();
    api.categoryList = [mukena, gamis, empty];
    const day = (d: number) => `2026-10-${String(d).padStart(2, "0")}T10:00:00+08:00`;

    const nagita = detailFixture(
      product({
        sku: "MN01",
        name: "MUKENA NAGITA",
        category: mukena,
        price: 69000,
        created_at: day(20),
        image_url: "https://img.test/nagita.webp",
      }),
    );
    const salvia = detailFixture(
      product({
        sku: "M65",
        name: "MUKENA SALVIA",
        category: mukena,
        price: 145000,
        has_variants: true,
        variant_count: 2,
        created_at: day(19),
      }),
      [
        variantFixture({ name: "MAROON", price: 145000, stock_qty: 1 }),
        variantFixture({
          name: "SAGE",
          price: 150000,
          online_price: 140000,
          stock_qty: 0,
          in_stock: false,
        }),
      ],
    );
    const habis = detailFixture(
      product({
        sku: "M01",
        name: "MUKENA LAMA",
        category: mukena,
        price: 50000,
        stock_qty: 0,
        in_stock: false,
        created_at: day(25),
      }),
    );
    const offline = detailFixture(
      product({ sku: "M02", name: "MUKENA OFFLINE", category: mukena, available_online: false }),
    );
    const syari = detailFixture(
      product({
        sku: "G10",
        name: "GAMIS SYARI ANNISA",
        category: gamis,
        price: 250000,
        created_at: day(1),
      }),
    );
    for (const d of [nagita, salvia, habis, offline, syari]) api.add(d);
    // 30 extra gamis to exercise paging.
    for (let i = 0; i < 30; i++) {
      api.add(
        detailFixture(
          product({
            sku: `GX${i}`,
            name: `GAMIS BASIC ${i}`,
            category: gamis,
            price: 100000 + i,
            created_at: day(2),
          }),
        ),
      );
    }
    const result = await syncStore(db, store, api, { fullDetail: true });
    expect(result.status).toBe("success");
  });
  afterAll(() => close());

  it("finds the store by tenant slug", async () => {
    expect((await getStoreByTenant(db, "faradiba"))?.id).toBe(storeId);
    expect(await getStoreByTenant(db, "tidak-ada")).toBeNull();
  });

  it("lists only categories with visible products, biggest first", async () => {
    const cats = await listCategories(db, storeId);
    expect(cats.map((c) => [c.name, c.count])).toEqual([
      ["GAMIS", 31],
      ["MUKENA", 3], // the offline one is not counted
    ]);
    expect(await getCategory(db, storeId, "mukena")).toMatchObject({ name: "MUKENA" });
    expect(await getCategory(db, storeId, "sarung")).toMatchObject({ name: "SARUNG" });
  });

  it("hides offline products and puts sold-out ones last", async () => {
    const cat = await getCategory(db, storeId, "mukena");
    const { items, total } = await listProducts(db, storeId, { categoryId: cat!.id });
    expect(total).toBe(3);
    expect(items.map((p) => p.name)).toEqual(["MUKENA NAGITA", "MUKENA SALVIA", "MUKENA LAMA"]);
  });

  it("filters to in-stock products and sorts by the price a customer pays", async () => {
    const cat = await getCategory(db, storeId, "mukena");
    const inStock = await listProducts(db, storeId, { categoryId: cat!.id, inStockOnly: true });
    expect(inStock.items.map((p) => p.name)).toEqual(["MUKENA NAGITA", "MUKENA SALVIA"]);

    const cheap = await listProducts(db, storeId, { categoryId: cat!.id, sort: "termurah" });
    expect(cheap.items.map((p) => p.name)).toEqual([
      "MUKENA NAGITA",
      "MUKENA SALVIA",
      "MUKENA LAMA",
    ]);
    const salvia = cheap.items[1];
    expect([salvia.priceMin, salvia.priceMax]).toEqual([140000, 145000]);
  });

  it("pages through results and clamps out-of-range pages", async () => {
    const first = await listProducts(db, storeId, { page: 1 });
    expect(first.total).toBe(34);
    expect(first.pageCount).toBe(2);
    expect(first.items).toHaveLength(PAGE_SIZE);
    const last = await listProducts(db, storeId, { page: 99 });
    expect(last.page).toBe(2);
    expect(last.items).toHaveLength(34 - PAGE_SIZE);
    const ids = new Set([...first.items, ...last.items].map((p) => p.id));
    expect(ids.size).toBe(34);
  });

  it("puts photographed in-stock products first on the home rails", async () => {
    const featured = await listFeatured(db, storeId, { limit: 3 });
    expect(featured[0].name).toBe("MUKENA NAGITA");
    expect(featured.map((p) => p.name)).not.toContain("MUKENA LAMA");
  });

  it("searches by name with typos, by SKU and by colour", async () => {
    const names = async (q: string) => (await searchProducts(db, storeId, q)).map((p) => p.name);
    expect(await names("nagita")).toEqual(["MUKENA NAGITA"]);
    expect(await names("mukna")).toEqual(
      expect.arrayContaining(["MUKENA NAGITA", "MUKENA SALVIA", "MUKENA LAMA"]),
    );
    expect(await names("mukna")).not.toContain("MUKENA OFFLINE");
    expect(await names("g10")).toEqual(["GAMIS SYARI ANNISA"]);
    expect(await names("maroon")).toEqual(["MUKENA SALVIA"]);
    // Every word has to match: a colour narrows the products down.
    expect(await names("mukna maroon")).toEqual(["MUKENA SALVIA"]);
    expect(await names("gamis maroon")).toEqual([]);
    expect(await names("m")).toEqual([]);
    expect(await names("%%")).toEqual([]); // wildcards are literal
  });

  it("loads a product with its variants and photos", async () => {
    const salvia = await getProduct(db, storeId, "mukena-salvia-m65");
    expect(salvia?.category).toMatchObject({ name: "MUKENA", slug: "mukena" });
    expect(salvia?.variants.map((v) => [v.name, v.stockQty])).toEqual([
      ["MAROON", 1],
      ["SAGE", 0],
    ]);
    expect(salvia?.images.every((i) => i.variantId)).toBe(true);
    expect(await getProduct(db, storeId, "mukena-offline-m02")).toBeNull();
  });
});
