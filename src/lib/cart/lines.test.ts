import { describe, expect, it } from "vitest";

import {
  MAX_LINES,
  addLine,
  applyServerLines,
  clampQty,
  lineKey,
  parseLines,
  removeLine,
  setQty,
  totals,
  type CartLine,
} from "./lines";

const line = (o: Partial<CartLine> = {}): CartLine => ({
  productId: "p1",
  variantId: "v1",
  slug: "mukena-salvia-m65",
  name: "MUKENA SALVIA",
  variantName: "MAROON",
  sku: "M65",
  imageUrl: "",
  unitPrice: 145000,
  qty: 1,
  minOrderQty: 1,
  maxQty: 5,
  unit: "pcs",
  ...o,
});

describe("cart lines", () => {
  it("keeps quantities between the minimum order and the stock", () => {
    expect(clampQty(0, { minOrderQty: 2, maxQty: 5 })).toBe(2);
    expect(clampQty(9, { minOrderQty: 1, maxQty: 5 })).toBe(5);
    expect(clampQty(3, { minOrderQty: 4, maxQty: 3 })).toBe(0);
    expect(clampQty(500, { minOrderQty: 1, maxQty: 1000 })).toBe(99);
  });

  it("merges the same product and colour and caps at the stock", () => {
    let lines = addLine([], line({ qty: 2 }))!;
    lines = addLine(lines, line({ qty: 4 }))!;
    expect(lines).toHaveLength(1);
    expect(lines[0].qty).toBe(5);
    lines = addLine(lines, line({ variantId: "v2", variantName: "SAGE" }))!;
    expect(lines).toHaveLength(2);
  });

  it("refuses sold-out lines and carts that are full", () => {
    expect(addLine([], line({ maxQty: 0 }))).toBeNull();
    const full = Array.from({ length: MAX_LINES }, (_, i) => line({ productId: `p${i}` }));
    expect(addLine(full, line({ productId: "baru" }))).toBeNull();
  });

  it("changes, removes and totals lines", () => {
    let lines = [line(), line({ productId: "p2", variantId: null, unitPrice: 69000, qty: 2 })];
    lines = setQty(lines, lineKey(lines[0]), 3);
    expect(totals(lines)).toEqual({ items: 5, subtotal: 3 * 145000 + 2 * 69000 });
    lines = removeLine(lines, "p2:-");
    expect(lines).toHaveLength(1);
  });

  it("ignores broken stored data", () => {
    expect(parseLines(null)).toEqual([]);
    expect(parseLines("{oops")).toEqual([]);
    expect(parseLines(JSON.stringify([line(), { productId: 1 }]))).toHaveLength(1);
  });

  it("applies the server's prices and stock and drops lines that cannot be ordered", () => {
    const lines = [line({ qty: 3 }), line({ variantId: "v2" }), line({ productId: "gone" })];
    const next = applyServerLines(lines, [
      { productId: "p1", variantId: "v1", unitPrice: 150000, qty: 2, stockQty: 2, minOrderQty: 1 },
      { productId: "p1", variantId: "v2", unitPrice: 145000, qty: 0, stockQty: 0, minOrderQty: 1 },
    ]);
    expect(next).toEqual([line({ qty: 2, unitPrice: 150000, maxQty: 2 })]);
  });
});
