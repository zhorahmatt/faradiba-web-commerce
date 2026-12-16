import { randomUUID } from "node:crypto";

import { and, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import type { Db } from "@/db";
import { categories, images, products, stores, syncRuns, variants } from "@/db/schema";
import { KodeOneAuthError } from "@/lib/kodeone/client";
import {
  detailFixture,
  imageFixture,
  productFixture,
  variantFixture,
} from "@/lib/kodeone/fixtures";
import { freshTestDb, testDbUrl } from "@/test/db";
import { FakeCatalog } from "@/test/fake-catalog";

import { refreshProduct, syncStore } from "./sync";

describe.skipIf(!testDbUrl)("syncStore", () => {
  let db: Db;
  let close: () => Promise<void>;
  let store: typeof stores.$inferSelect;
  let api: FakeCatalog;
  const mukena = { id: randomUUID(), name: "MUKENA" };

  beforeEach(async () => {
    await close?.();
    ({ db, close } = await freshTestDb());
    [store] = await db
      .insert(stores)
      .values({ slug: "faradiba", name: "Faradiba Pusat", apiKeyEnv: "KODEONE_KEY_PUSAT" })
      .returning();
    api = new FakeCatalog();
    api.categoryList = [mukena];
  });
  afterAll(() => close());

  const reloadStore = async () => {
    [store] = await db.select().from(stores).where(eq(stores.id, store.id));
  };
  const productBySku = async (sku: string) =>
    (await db.select().from(products).where(eq(products.sku, sku)))[0];

  it("sinkron pertama menyalin produk, varian, foto, dan kategori", async () => {
    const abu = variantFixture({ name: "ABU SILVER", price: 100000, stock_qty: 2 });
    const pink = variantFixture({
      name: "PINK SALEM",
      price: 95000,
      stock_qty: 0,
      in_stock: false,
    });
    api.add(
      detailFixture(
        productFixture({ sku: "M16", category: mukena }),
        [abu, pink],
        [imageFixture({ is_primary: true })],
      ),
    );
    api.add(detailFixture(productFixture({ sku: "SR01", name: "SARUNG", unit: "PCS" })));

    const res = await syncStore(db, store, api);

    expect(res).toMatchObject({ status: "success", productsSeen: 2, detailsFetched: 2 });
    const m16 = await productBySku("M16");
    expect(m16).toMatchObject({
      slug: "mukena-sahara-m16",
      priceFrom: 95000,
      stockQty: 2,
      unit: "pcs",
    });
    expect(m16.categoryId).not.toBeNull();
    const vs = await db.select().from(variants).where(eq(variants.productId, m16.id));
    expect(vs.map((v) => [v.name, v.stockQty, v.inStock])).toEqual(
      expect.arrayContaining([
        ["ABU SILVER", 2, true],
        ["PINK SALEM", 0, false],
      ]),
    );
    const imgs = await db.select().from(images).where(eq(images.productId, m16.id));
    expect(imgs).toHaveLength(3);
    expect(imgs.filter((i) => i.variantId)).toHaveLength(2);
    await reloadStore();
    expect(store.kodeoneTenantId).toBe(api.tenantId);
    const [run] = await db.select().from(syncRuns);
    expect(run).toMatchObject({ status: "success", productsSeen: 2, requests: 5 });
  });

  it("image_url dan price_from diambil dari detail, bukan dari daftar", async () => {
    const v = variantFixture({ price: 165000, stock_qty: 0, in_stock: false });
    const detail = {
      ...detailFixture(productFixture({ sku: "MSKF01" }), [v]),
      image_url: "https://img.test/b.webp",
    };
    api.add(detail, { price_from: null, image_url: "https://img.test/a.webp" });

    await syncStore(db, store, api);

    expect(await productBySku("MSKF01")).toMatchObject({
      priceFrom: 165000,
      imageUrl: "https://img.test/b.webp",
    });
  });

  it("foto dari daftar dipakai bila detail tidak punya foto sama sekali", async () => {
    const d = detailFixture(productFixture({ sku: "T1" }));
    api.add(d, { image_url: "https://img.test/list.webp" });
    await syncStore(db, store, api);
    expect((await productBySku("T1")).imageUrl).toBe("https://img.test/list.webp");
  });

  it("sinkron berikutnya hanya mengambil detail produk baru, berubah, atau bervarian", async () => {
    const plain = detailFixture(productFixture({ sku: "P1" }));
    const changed = detailFixture(productFixture({ sku: "P2", price: 50000 }));
    const withVariants = detailFixture(productFixture({ sku: "V1" }), [variantFixture()]);
    api.add(plain);
    api.add(changed);
    api.add(withVariants);
    await syncStore(db, store, api);

    api.detailCalls = [];
    const updated = { ...changed, price: 60000, updated_at: "2026-12-16T10:00:00+08:00" };
    api.list[1] = { ...api.list[1], price: 60000, updated_at: updated.updated_at };
    api.details.set(changed.id, updated);
    const fresh = detailFixture(productFixture({ sku: "N1" }));
    api.add(fresh);

    await syncStore(db, store, api);

    expect(api.detailCalls.sort()).toEqual([changed.id, withVariants.id, fresh.id].sort());
    expect((await productBySku("P2")).price).toBe(60000);
  });

  it("slug tidak berubah walau nama produk diganti, dan slug ganda diberi akhiran", async () => {
    api.add(detailFixture(productFixture({ sku: "", name: "MUKENA BALI" })));
    api.add(detailFixture(productFixture({ sku: "", name: "MUKENA BALI" })));
    await syncStore(db, store, api);
    const slugs = (await db.select({ slug: products.slug }).from(products)).map((r) => r.slug);
    expect(slugs.sort()).toEqual(["mukena-bali", "mukena-bali-2"]);

    api.list[0] = { ...api.list[0], name: "MUKENA BALI PREMIUM" };
    await syncStore(db, store, api);
    const [p] = await db.select().from(products).where(eq(products.kodeoneId, api.list[0].id));
    expect(p).toMatchObject({ name: "MUKENA BALI PREMIUM", slug: "mukena-bali" });
  });

  it("produk yang hilang dari daftar disembunyikan, lalu tampil lagi bila kembali", async () => {
    const items = Array.from({ length: 4 }, (_, i) =>
      detailFixture(productFixture({ sku: `K${i}` })),
    );
    items.forEach((d) => api.add(d));
    await syncStore(db, store, api);

    const gone = api.list.pop()!;
    const res = await syncStore(db, store, api);
    expect(res.productsDeactivated).toBe(1);
    expect((await productBySku(gone.sku)).isActive).toBe(false);

    api.list.push(gone);
    await syncStore(db, store, api);
    expect((await productBySku(gone.sku)).isActive).toBe(true);
  });

  it("produk yang menjawab 404 saat detail disembunyikan", async () => {
    api.add(detailFixture(productFixture({ sku: "X1" })));
    api.add(detailFixture(productFixture({ sku: "X2" })));
    api.details.delete(api.list[1].id);
    await syncStore(db, store, api);
    expect((await productBySku("X2")).isActive).toBe(false);
    expect((await productBySku("X1")).isActive).toBe(true);
  });

  it("varian dan foto yang dihapus toko ikut terhapus", async () => {
    const keep = variantFixture({ name: "SAGE" });
    const drop = variantFixture({ name: "SILVER" });
    const d = detailFixture(productFixture({ sku: "VV" }), [keep, drop]);
    api.add(d);
    await syncStore(db, store, api);

    api.details.set(d.id, detailFixture({ ...api.list[0] }, [keep]));
    await syncStore(db, store, api);

    const p = await productBySku("VV");
    const vs = await db.select().from(variants).where(eq(variants.productId, p.id));
    expect(vs.map((v) => v.name)).toEqual(["SAGE"]);
    const imgs = await db.select().from(images).where(eq(images.productId, p.id));
    expect(imgs).toHaveLength(1);
  });

  it("menolak menyembunyikan sebagian besar katalog sekaligus", async () => {
    Array.from({ length: 10 }, (_, i) => detailFixture(productFixture({ sku: `B${i}` }))).forEach(
      (d) => api.add(d),
    );
    await syncStore(db, store, api);

    api.list = api.list.slice(0, 2);
    const res = await syncStore(db, store, api);

    expect(res.status).toBe("failed");
    expect(res.needsAttention).toBe(true);
    const active = await db.select().from(products).where(eq(products.isActive, true));
    expect(active).toHaveLength(10);
  });

  it("kunci yang membuka toko lain menggagalkan sinkron", async () => {
    api.slug = "faradiba-adhiyaksa";
    api.add(detailFixture(productFixture()));
    const res = await syncStore(db, store, api);
    expect(res).toMatchObject({ status: "failed", needsAttention: true });
    expect(await db.select().from(products)).toHaveLength(0);
  });

  it("401 dicatat dan ditandai perlu tindakan", async () => {
    api.meError = new KodeOneAuthError("KodeOne 401: API key tidak valid", 401, "/me");
    const res = await syncStore(db, store, api);
    expect(res).toMatchObject({ status: "failed", errorStatus: 401, needsAttention: true });
    const [run] = await db.select().from(syncRuns);
    expect(run).toMatchObject({ status: "failed", errorStatus: 401 });
  });

  it("tidak berjalan ganda untuk cabang yang sama", async () => {
    await db.insert(syncRuns).values({ storeId: store.id, kind: "catalog", status: "running" });
    const res = await syncStore(db, store, api);
    expect(res.status).toBe("skipped");
  });

  it("kategori yang hilang dinonaktifkan", async () => {
    api.categoryList = [mukena, { id: randomUUID(), name: "SARUNG" }];
    await syncStore(db, store, api);
    api.categoryList = [mukena];
    await syncStore(db, store, api);
    const rows = await db
      .select({ name: categories.name, isActive: categories.isActive })
      .from(categories)
      .where(and(eq(categories.storeId, store.id)));
    expect(rows).toEqual(
      expect.arrayContaining([
        { name: "MUKENA", isActive: true },
        { name: "SARUNG", isActive: false },
      ]),
    );
  });
});

describe.skipIf(!testDbUrl)("refreshProduct", () => {
  let db: Db;
  let close: () => Promise<void>;
  let store: typeof stores.$inferSelect;
  let api: FakeCatalog;

  beforeEach(async () => {
    await close?.();
    ({ db, close } = await freshTestDb());
    [store] = await db
      .insert(stores)
      .values({ slug: "faradiba", name: "Faradiba Pusat", apiKeyEnv: "KODEONE_KEY_PUSAT" })
      .returning();
    api = new FakeCatalog();
  });
  afterAll(() => close());

  it("menyimpan stok varian terbaru dan waktu cek stok", async () => {
    const abu = variantFixture({ name: "ABU", stock_qty: 4 });
    const detail = detailFixture(
      productFixture({ sku: "M70", has_variants: true, variant_count: 1, stock_qty: 4 }),
      [abu],
    );
    api.add(detail);
    await syncStore(db, store, api, { fullDetail: true });

    api.details.set(detail.id, {
      ...detail,
      stock_qty: 1,
      variants: [{ ...abu, stock_qty: 1 }],
    });
    const at = new Date("2026-12-16T09:00:00Z");
    expect(await refreshProduct(db, store, api, detail.id, at)).toBe("updated");

    const [product] = await db.select().from(products).where(eq(products.kodeoneId, detail.id));
    expect(product.stockQty).toBe(1);
    expect(product.stockCheckedAt).toEqual(at);
    const [variant] = await db.select().from(variants).where(eq(variants.productId, product.id));
    expect(variant.stockQty).toBe(1);
  });

  it("menyembunyikan produk yang dijawab 404", async () => {
    const detail = detailFixture(productFixture({ sku: "M71" }));
    api.add(detail);
    await syncStore(db, store, api, { fullDetail: true });
    api.details.delete(detail.id);

    expect(await refreshProduct(db, store, api, detail.id)).toBe("gone");
    const [product] = await db.select().from(products).where(eq(products.kodeoneId, detail.id));
    expect(product.isActive).toBe(false);
  });
});
