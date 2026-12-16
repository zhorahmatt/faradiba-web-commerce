import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { Db } from "@/db";
import { orderItems, orders, products, stores, variants } from "@/db/schema";
import { syncStore } from "@/lib/catalog/sync";
import { detailFixture, productFixture, variantFixture } from "@/lib/kodeone/fixtures";
import { freshTestDb, testDbUrl } from "@/test/db";
import { FakeCatalog } from "@/test/fake-catalog";

import {
  customerSchema,
  normalizePhone,
  orderCode,
  priceCart,
  saveOrder,
  whatsappMessage,
  type PricedLine,
} from "./checkout";

describe("normalizePhone", () => {
  it("accepts Indonesian mobile numbers in the usual forms", () => {
    expect(normalizePhone("0812-3456-7890")).toBe("6281234567890");
    expect(normalizePhone("+62 812 3456 7890")).toBe("6281234567890");
    expect(normalizePhone("81234567890")).toBe("6281234567890");
  });
  it("rejects landlines, short numbers and text", () => {
    expect(normalizePhone("0411-123456")).toBeNull();
    expect(normalizePhone("0812")).toBeNull();
    expect(normalizePhone("halo")).toBeNull();
  });
});

describe("customerSchema", () => {
  it("needs an address only for delivery", () => {
    const base = { name: "Siti", phone: "081234567890", notes: "" };
    expect(customerSchema.safeParse({ ...base, fulfilment: "ambil" }).success).toBe(true);
    expect(customerSchema.safeParse({ ...base, fulfilment: "antar", address: "" }).success).toBe(
      false,
    );
    const ok = customerSchema.safeParse({
      ...base,
      fulfilment: "antar",
      address: "Jl. Adhyaksa Baru No. 1, Makassar",
    });
    expect(ok.success && ok.data.phone).toBe("6281234567890");
  });
});

describe("orderCode", () => {
  it("uses the Makassar date and an unambiguous suffix", () => {
    const code = orderCode(new Date("2026-12-16T17:30:00Z"), () => 0);
    expect(code).toBe("FD-1217-2222"); // 01:30 the next day in Makassar
    expect(orderCode()).toMatch(/^FD-\d{4}-[2-9A-HJKMNP-Z]{4}$/);
  });
});

describe("whatsappMessage", () => {
  const line: PricedLine = {
    productId: "p",
    variantId: "v",
    slug: "mukena-salvia-m65",
    sku: "M65",
    name: "MUKENA SALVIA",
    variantName: "MAROON",
    unitPrice: 145000,
    qty: 2,
    stockQty: 5,
    minOrderQty: 1,
  };
  it("lists items, total and the customer's details", () => {
    const text = whatsappMessage({
      storeName: "Faradiba Pusat",
      code: "FD-1216-ABCD",
      lines: [line],
      customer: {
        name: "Siti",
        phone: "6281234567890",
        fulfilment: "ambil",
        address: "",
        notes: "",
      },
    });
    expect(text).toContain("Kode pesanan: FD-1216-ABCD");
    expect(text).toContain("1. Mukena Salvia (Maroon) [M65]");
    expect(text).toContain("2 x Rp 145.000 = Rp 290.000");
    expect(text).toContain("Total: Rp 290.000 (belum termasuk ongkir)");
    expect(text).toContain("Pengiriman: ambil di toko");
    expect(text).not.toContain("Catatan");
  });
});

describe.skipIf(!testDbUrl)("priceCart and saveOrder", () => {
  let db: Db;
  let close: () => Promise<void>;
  let storeId: string;
  const ids: Record<string, { product: string; variants: Record<string, string> }> = {};

  beforeAll(async () => {
    ({ db, close } = await freshTestDb());
    const [store] = await db
      .insert(stores)
      .values({ slug: "faradiba", name: "Faradiba Pusat", apiKeyEnv: "KODEONE_KEY_PUSAT" })
      .returning();
    storeId = store.id;
    const api = new FakeCatalog();
    api.add(
      detailFixture(
        productFixture({ sku: "MN01", name: "MUKENA NAGITA", price: 69000, stock_qty: 3 }),
      ),
    );
    api.add(
      detailFixture(
        productFixture({ sku: "M65", name: "MUKENA SALVIA", has_variants: true, variant_count: 2 }),
        [
          variantFixture({ name: "MAROON", price: 145000, stock_qty: 2 }),
          variantFixture({ name: "SAGE", price: 150000, stock_qty: 0, in_stock: false }),
        ],
      ),
    );
    api.add(
      detailFixture(
        productFixture({ sku: "M02", name: "MUKENA OFFLINE", available_online: false }),
      ),
    );
    await syncStore(db, store, api, { fullDetail: true });

    for (const p of await db.select().from(products)) {
      const vs = await db.select().from(variants).where(eq(variants.productId, p.id));
      ids[p.sku] = { product: p.id, variants: Object.fromEntries(vs.map((v) => [v.name, v.id])) };
    }
  });
  afterAll(() => close());

  it("prices lines from the database and reports nothing when the cart is current", async () => {
    const { lines, issues } = await priceCart(db, storeId, [
      { productId: ids.MN01.product, variantId: null, qty: 2, unitPrice: 69000 },
      { productId: ids.M65.product, variantId: ids.M65.variants.MAROON, qty: 1, unitPrice: 145000 },
    ]);
    expect(issues).toEqual([]);
    expect(lines.map((l) => [l.sku, l.qty, l.unitPrice])).toEqual([
      ["MN01", 2, 69000],
      ["M65", 1, 145000],
    ]);
  });

  it("flags sold-out, short stock, price changes and products no longer sold", async () => {
    const { lines, issues } = await priceCart(db, storeId, [
      { productId: ids.MN01.product, variantId: null, qty: 5, unitPrice: 60000 },
      { productId: ids.M65.product, variantId: ids.M65.variants.SAGE, qty: 1, unitPrice: 150000 },
      { productId: ids.M65.product, variantId: null, qty: 1, unitPrice: 145000 },
      { productId: ids.M02.product, variantId: null, qty: 1, unitPrice: 100000 },
      { productId: randomUUID(), variantId: null, qty: 1, unitPrice: 1 },
    ]);
    expect(issues.map((i) => i.kind)).toEqual([
      "stok_kurang",
      "harga_berubah",
      "habis",
      "hilang",
      "hilang",
      "hilang",
    ]);
    expect(lines.find((l) => l.sku === "MN01")).toMatchObject({ qty: 3, unitPrice: 69000 });
    expect(lines.find((l) => l.variantName === "SAGE")?.qty).toBe(0);
  });

  it("saves a summary without customer details and retries a taken code", async () => {
    const { lines } = await priceCart(db, storeId, [
      { productId: ids.MN01.product, variantId: null, qty: 2, unitPrice: 69000 },
    ]);
    const first = await saveOrder(db, storeId, "ambil", lines, () => "FD-1216-AAAA");
    const codes = ["FD-1216-AAAA", "FD-1216-BBBB"];
    const second = await saveOrder(db, storeId, "antar", lines, () => codes.shift()!);
    expect([first, second]).toEqual(["FD-1216-AAAA", "FD-1216-BBBB"]);

    const [order] = await db.select().from(orders).where(eq(orders.code, second));
    expect(order).toMatchObject({ fulfilment: "antar", itemCount: 2, subtotal: 138000 });
    expect(Object.keys(order)).not.toContain("customerPhone");
    const items = await db.select().from(orderItems).where(eq(orderItems.orderId, order.id));
    expect(items).toHaveLength(1);
  });
});
