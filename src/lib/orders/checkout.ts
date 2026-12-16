/**
 * Checkout rules: the cart on the device is only a wish list. Before an order is sent,
 * every line is re-read from the database (after a live stock check), prices come from
 * the server, and quantities are cut to what is in stock. Customer details only go into
 * the WhatsApp message; the database keeps a summary without them.
 */
import { randomInt } from "node:crypto";

import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";

import type { Db } from "@/db";
import { orderItems, orders, products, variants } from "@/db/schema";
import { displayName, effectivePrice, formatRupiah } from "@/lib/format";

export const MAX_ORDER_LINES = 30;
export const MAX_ORDER_QTY = 99;

export const cartInputSchema = z
  .array(
    z.object({
      productId: z.uuid(),
      variantId: z.uuid().nullable(),
      qty: z.number().int().min(1).max(MAX_ORDER_QTY),
      /** Price the visitor saw, to tell them when it changed. */
      unitPrice: z.number().int().min(0),
    }),
  )
  .min(1, "Keranjang kosong")
  .max(MAX_ORDER_LINES);

export type CartInput = z.infer<typeof cartInputSchema>;

/** Indonesian mobile number to 62… form, or null when it does not look like one. */
export function normalizePhone(raw: string): string | null {
  const digits = raw.replace(/[\s().-]/g, "").replace(/^\+/, "");
  if (!/^\d+$/.test(digits)) return null;
  const national = digits.startsWith("62")
    ? digits.slice(2)
    : digits.startsWith("0")
      ? digits.slice(1)
      : digits;
  if (!/^8\d{8,12}$/.test(national)) return null;
  return `62${national}`;
}

const customerBase = {
  name: z.string().trim().min(2, "Isi nama").max(80),
  phone: z
    .string()
    .trim()
    .transform((v, ctx) => {
      const phone = normalizePhone(v);
      if (!phone) {
        ctx.addIssue({ code: "custom", message: "Nomor HP tidak valid, contoh 0812xxxxxxx" });
        return z.NEVER;
      }
      return phone;
    }),
  notes: z.string().trim().max(300).default(""),
};

/** One schema per way of receiving, so a missing address is reported with the other fields. */
export const customerSchema = z.discriminatedUnion("fulfilment", [
  z.object({
    ...customerBase,
    fulfilment: z.literal("antar"),
    address: z.string().trim().min(10, "Isi alamat pengiriman lengkap").max(500),
  }),
  z.object({
    ...customerBase,
    fulfilment: z.literal("ambil"),
    address: z.string().trim().max(500).default(""),
  }),
]);

export type Customer = z.infer<typeof customerSchema>;

export type PricedLine = {
  productId: string;
  variantId: string | null;
  slug: string;
  sku: string;
  name: string;
  variantName: string | null;
  unitPrice: number;
  qty: number;
  /** Stock now; 0 when sold out or no longer sold. */
  stockQty: number;
  minOrderQty: number;
};

export type CartIssue = {
  productId: string;
  variantId: string | null;
  kind: "hilang" | "habis" | "stok_kurang" | "harga_berubah";
  message: string;
};

/** Current price and stock for each requested line, plus what changed since it was added. */
export async function priceCart(
  db: Db,
  storeId: string,
  input: CartInput,
): Promise<{ lines: PricedLine[]; issues: CartIssue[] }> {
  const productIds = [...new Set(input.map((l) => l.productId))];
  const variantIds = input.flatMap((l) => (l.variantId ? [l.variantId] : []));
  const [productRows, variantRows] = await Promise.all([
    db
      .select()
      .from(products)
      .where(
        and(
          eq(products.storeId, storeId),
          inArray(products.id, productIds),
          eq(products.isActive, true),
          eq(products.availableOnline, true),
        ),
      ),
    variantIds.length
      ? db
          .select()
          .from(variants)
          .where(and(inArray(variants.id, variantIds), eq(variants.isActive, true)))
      : Promise.resolve([]),
  ]);
  const productById = new Map(productRows.map((p) => [p.id, p]));
  const variantById = new Map(variantRows.map((v) => [v.id, v]));

  const lines: PricedLine[] = [];
  const issues: CartIssue[] = [];
  for (const item of input) {
    const product = productById.get(item.productId);
    const variant = item.variantId ? variantById.get(item.variantId) : null;
    const ref = { productId: item.productId, variantId: item.variantId };
    if (
      !product ||
      (item.variantId && (!variant || variant.productId !== product.id)) ||
      (!item.variantId && product.hasVariants)
    ) {
      issues.push({ ...ref, kind: "hilang", message: "Produk ini sudah tidak dijual" });
      continue;
    }
    const name = displayName(product.name);
    const label = variant ? `${name} (${displayName(variant.name)})` : name;
    const unitPrice = effectivePrice(variant ?? product);
    const inStock = variant ? variant.inStock : product.inStock;
    const stockQty = inStock ? Math.max((variant ?? product).stockQty, 0) : 0;
    const minOrderQty = Math.max(product.minOrderQty, 1);
    let qty = item.qty;

    if (stockQty < minOrderQty) {
      issues.push({ ...ref, kind: "habis", message: `${label} sudah habis` });
      qty = 0;
    } else if (qty > stockQty) {
      issues.push({
        ...ref,
        kind: "stok_kurang",
        message: `Stok ${label} tinggal ${stockQty}; jumlahnya sudah disesuaikan`,
      });
      qty = stockQty;
    }
    qty = qty > 0 ? Math.max(qty, minOrderQty) : 0;
    if (unitPrice !== item.unitPrice) {
      issues.push({
        ...ref,
        kind: "harga_berubah",
        message: `Harga ${label} sekarang ${formatRupiah(unitPrice)}`,
      });
    }
    lines.push({
      productId: product.id,
      variantId: variant?.id ?? null,
      slug: product.slug,
      sku: (variant?.sku || product.sku).trim(),
      name: product.name,
      variantName: variant?.name ?? null,
      unitPrice,
      qty,
      stockQty,
      minOrderQty,
    });
  }
  return { lines, issues };
}

const CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

/** FD-MMDD-XXXX in Makassar time; short enough to read out on the phone. */
export function orderCode(now = new Date(), rand: (max: number) => number = randomInt): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Makassar",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const mmdd = `${parts.find((p) => p.type === "month")!.value}${parts.find((p) => p.type === "day")!.value}`;
  const suffix = Array.from({ length: 4 }, () => CODE_ALPHABET[rand(CODE_ALPHABET.length)]).join(
    "",
  );
  return `FD-${mmdd}-${suffix}`;
}

export function orderTotals(lines: Pick<PricedLine, "qty" | "unitPrice">[]) {
  return {
    items: lines.reduce((n, l) => n + l.qty, 0),
    subtotal: lines.reduce((n, l) => n + l.qty * l.unitPrice, 0),
  };
}

export function whatsappMessage(opts: {
  storeName: string;
  code: string;
  lines: PricedLine[];
  customer: Customer;
}): string {
  const { storeName, code, lines, customer } = opts;
  const { subtotal } = orderTotals(lines);
  const items = lines.map((l, i) => {
    const title = `${displayName(l.name)}${l.variantName ? ` (${displayName(l.variantName)})` : ""}`;
    const sku = l.sku ? ` [${l.sku}]` : "";
    return `${i + 1}. ${title}${sku}\n   ${l.qty} x ${formatRupiah(l.unitPrice)} = ${formatRupiah(l.qty * l.unitPrice)}`;
  });
  return [
    `Halo ${storeName}, saya mau pesan. Kode pesanan: ${code}`,
    "",
    ...items,
    "",
    `Total: ${formatRupiah(subtotal)} (belum termasuk ongkir)`,
    "",
    `Nama: ${customer.name}`,
    `No. HP: ${customer.phone}`,
    customer.fulfilment === "antar"
      ? `Pengiriman: diantar\nAlamat: ${customer.address}`
      : "Pengiriman: ambil di toko",
    customer.notes ? `Catatan: ${customer.notes}` : "",
  ]
    .filter((line, i, all) => line !== "" || all[i - 1] !== "")
    .join("\n")
    .trim();
}

export function whatsappUrl(number: string, message: string): string {
  return `https://wa.me/${number.replace(/\D/g, "")}?text=${encodeURIComponent(message)}`;
}

/** Stores the order summary; retries with a new code on the rare collision. */
export async function saveOrder(
  db: Db,
  storeId: string,
  fulfilment: Customer["fulfilment"],
  lines: PricedLine[],
  makeCode: () => string = () => orderCode(),
): Promise<string> {
  const { items, subtotal } = orderTotals(lines);
  for (let attempt = 0; ; attempt++) {
    const code = makeCode();
    try {
      await db.transaction(async (tx) => {
        const [order] = await tx
          .insert(orders)
          .values({ storeId, code, fulfilment, itemCount: items, subtotal })
          .returning({ id: orders.id });
        await tx.insert(orderItems).values(
          lines.map((l) => ({
            orderId: order.id,
            productId: l.productId,
            variantId: l.variantId,
            sku: l.sku,
            name: l.name,
            variantName: l.variantName,
            unitPrice: l.unitPrice,
            qty: l.qty,
          })),
        );
      });
      return code;
    } catch (err) {
      const e = err as { code?: string; cause?: { code?: string } };
      const duplicate = (e.cause?.code ?? e.code) === "23505";
      if (!duplicate || attempt >= 4) throw err;
    }
  }
}
