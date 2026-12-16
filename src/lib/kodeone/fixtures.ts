/** Test fixtures shaped like Catalog API responses. Ids are random; no real store data. */
import { randomUUID } from "node:crypto";

import type { KodeOneImage, KodeOneProduct, KodeOneProductDetail, KodeOneVariant } from "./types";

export function productFixture(overrides: Partial<KodeOneProduct> = {}): KodeOneProduct {
  return {
    id: randomUUID(),
    sku: "M16",
    barcode: "",
    name: "MUKENA SAHARA",
    description: "",
    category: null,
    price: 100000,
    online_price: null,
    price_from: null,
    unit: "PCS",
    weight_grams: 475,
    min_order_qty: 1,
    stock_qty: 5,
    in_stock: true,
    available_online: true,
    has_variants: false,
    variant_count: 0,
    image_url: "",
    created_at: "2026-10-09T19:50:00+08:00",
    updated_at: "2026-10-11T16:54:12+08:00",
    ...overrides,
  };
}

export function imageFixture(overrides: Partial<KodeOneImage> = {}): KodeOneImage {
  const id = randomUUID();
  return {
    id,
    url: `https://img.test/${id}.webp`,
    is_primary: false,
    order: 0,
    variant_id: null,
    ...overrides,
  };
}

export function variantFixture(overrides: Partial<KodeOneVariant> = {}): KodeOneVariant {
  const id = overrides.id ?? randomUUID();
  const name = overrides.name ?? "ABU SILVER";
  return {
    id,
    name,
    sku: "",
    barcode: "",
    price: 100000,
    online_price: null,
    stock_qty: 3,
    in_stock: true,
    weight_grams: 475,
    values: [{ type: "WARNA", value: name }],
    images: [imageFixture({ variant_id: id, is_primary: true })],
    ...overrides,
  };
}

/** Detail consistent with its variants (stock = sum, price_from = cheapest). */
export function detailFixture(
  base: KodeOneProduct,
  variants: KodeOneVariant[] = [],
  images: KodeOneImage[] = [],
): KodeOneProductDetail {
  const has = variants.length > 0;
  const stock = has ? variants.reduce((s, v) => s + Math.max(v.stock_qty, 0), 0) : base.stock_qty;
  return {
    ...base,
    has_variants: has,
    variant_count: variants.length,
    stock_qty: stock,
    in_stock: stock > 0,
    price_from: has ? Math.min(...variants.map((v) => v.price)) : null,
    images,
    variant_types: has
      ? [{ id: randomUUID(), name: "WARNA", values: variants.map((v) => v.name) }]
      : [],
    variants,
  };
}
