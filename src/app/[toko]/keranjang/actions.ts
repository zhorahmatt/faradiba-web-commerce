"use server";

/**
 * Cart checks and order placement. Server Actions are public POST endpoints: every input
 * is validated here, prices and stock come from the database, and orders are rate-limited.
 */
import { and, eq, inArray } from "drizzle-orm";
import { headers } from "next/headers";
import { z } from "zod";

import { getDb } from "@/db";
import { products } from "@/db/schema";
import { findBranch } from "@/lib/branches";
import {
  cartInputSchema,
  customerSchema,
  orderTotals,
  priceCart,
  saveOrder,
  whatsappMessage,
  whatsappUrl,
  type CartIssue,
  type PricedLine,
} from "@/lib/orders/checkout";
import { clientKey, createLimiter } from "@/lib/rate-limit";
import { refreshStockIfStale } from "@/lib/storefront/live-stock";
import { getStoreByTenant } from "@/lib/storefront/queries";

const checkLimiter = createLimiter(60, 60_000);
const orderLimiter = createLimiter(5, 10 * 60_000);

export type CheckedLine = Pick<
  PricedLine,
  "productId" | "variantId" | "unitPrice" | "qty" | "stockQty" | "minOrderQty"
>;

export type CartCheck =
  { ok: true; lines: CheckedLine[]; issues: CartIssue[] } | { ok: false; error: string };

export type PlaceOrderResult =
  | { ok: true; code: string; waUrl: string; message: string; subtotal: number; items: number }
  | {
      ok: false;
      error: string;
      issues?: CartIssue[];
      lines?: CheckedLine[];
      fields?: Record<string, string>;
    };

const slim = (lines: PricedLine[]): CheckedLine[] =>
  lines.map(({ productId, variantId, unitPrice, qty, stockQty, minOrderQty }) => ({
    productId,
    variantId,
    unitPrice,
    qty,
    stockQty,
    minOrderQty,
  }));

async function storeFor(branchCode: unknown) {
  const branch = findBranch(typeof branchCode === "string" ? branchCode : null);
  if (!branch) return null;
  const store = await getStoreByTenant(getDb(), branch.tenant);
  return store ? { branch, store } : null;
}

/** Current price and stock for the lines on the device (database only, no KodeOne call). */
export async function checkCart(branchCode: string, cart: unknown): Promise<CartCheck> {
  if (!checkLimiter.take(clientKey(await headers()))) {
    return { ok: false, error: "Terlalu sering, coba lagi sebentar." };
  }
  const input = cartInputSchema.safeParse(cart);
  const target = await storeFor(branchCode);
  if (!input.success || !target) return { ok: false, error: "Keranjang tidak valid." };
  const { lines, issues } = await priceCart(getDb(), target.store.id, input.data);
  return { ok: true, lines: slim(lines), issues };
}

/**
 * Re-checks stock with KodeOne, re-prices the cart and, when nothing changed, saves the
 * order summary and returns the WhatsApp link. When something changed, nothing is saved:
 * the visitor sees the corrected cart and confirms again.
 */
export async function placeOrder(
  branchCode: string,
  cart: unknown,
  customerInput: unknown,
): Promise<PlaceOrderResult> {
  const input = cartInputSchema.safeParse(cart);
  const customer = customerSchema.safeParse(customerInput);
  const target = await storeFor(branchCode);
  if (!target || !input.success) return { ok: false, error: "Keranjang tidak valid." };
  if (!customer.success) {
    const fields: Record<string, string> = {};
    for (const issue of customer.error.issues) fields[String(issue.path[0])] ??= issue.message;
    return { ok: false, error: "Periksa lagi data pemesan.", fields };
  }
  const { branch, store } = target;
  if (!store.whatsappNumber) {
    return { ok: false, error: `Nomor WhatsApp ${branch.name} belum diatur.` };
  }
  if (!orderLimiter.take(clientKey(await headers()))) {
    return {
      ok: false,
      error: "Terlalu banyak pesanan dari perangkat ini. Coba lagi 10 menit lagi.",
    };
  }

  const db = getDb();
  // Live stock for every product in the cart (bounded by the live-stock limiter).
  const ids = [...new Set(input.data.map((l) => l.productId))];
  const rows = await db
    .select({ kodeoneId: products.kodeoneId, stockCheckedAt: products.stockCheckedAt })
    .from(products)
    .where(and(eq(products.storeId, store.id), inArray(products.id, ids)));
  for (const row of rows) await refreshStockIfStale(branch.tenant, row);

  const { lines, issues } = await priceCart(db, store.id, input.data);
  if (issues.length) {
    return {
      ok: false,
      error: "Ada perubahan stok atau harga. Periksa keranjang lalu kirim lagi.",
      issues,
      lines: slim(lines),
    };
  }

  const code = await saveOrder(db, store.id, customer.data.fulfilment, lines);
  const message = whatsappMessage({ storeName: branch.name, code, lines, customer: customer.data });
  const { items, subtotal } = orderTotals(lines);
  return {
    ok: true,
    code,
    waUrl: whatsappUrl(store.whatsappNumber, message),
    message,
    subtotal,
    items,
  };
}

export type CustomerInput = z.input<typeof customerSchema>;
