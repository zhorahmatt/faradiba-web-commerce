/**
 * Cart lines kept on the visitor's device, one cart per branch. Pure functions so the
 * rules (merge, quantity bounds, totals) are tested without a browser.
 */
export type CartLine = {
  productId: string;
  variantId: string | null;
  slug: string;
  name: string;
  variantName: string | null;
  sku: string;
  imageUrl: string;
  /** Whether the photo may go through the image optimiser (decided on the server). */
  optimize?: boolean;
  /** Price when added; the server re-prices every line before an order is sent. */
  unitPrice: number;
  qty: number;
  minOrderQty: number;
  /** Stock when last checked; caps the stepper. */
  maxQty: number;
  unit: string;
};

export const MAX_LINES = 30;
export const MAX_QTY = 99;

export const lineKey = (l: Pick<CartLine, "productId" | "variantId">) =>
  `${l.productId}:${l.variantId ?? "-"}`;

export function clampQty(qty: number, line: Pick<CartLine, "minOrderQty" | "maxQty">): number {
  const max = Math.min(Math.max(line.maxQty, 0), MAX_QTY);
  const min = Math.max(line.minOrderQty, 1);
  if (max < min) return 0;
  return Math.min(Math.max(Math.trunc(qty) || min, min), max);
}

/** Adds a line, or more of the same product and colour. Returns null when it cannot fit. */
export function addLine(lines: CartLine[], line: CartLine): CartLine[] | null {
  const key = lineKey(line);
  const existing = lines.find((l) => lineKey(l) === key);
  if (!existing && lines.length >= MAX_LINES) return null;
  const merged = existing
    ? { ...line, qty: clampQty(existing.qty + line.qty, line) }
    : { ...line, qty: clampQty(line.qty, line) };
  if (merged.qty === 0) return null;
  return existing ? lines.map((l) => (lineKey(l) === key ? merged : l)) : [...lines, merged];
}

export function setQty(lines: CartLine[], key: string, qty: number): CartLine[] {
  return lines.map((l) => (lineKey(l) === key ? { ...l, qty: clampQty(qty, l) || l.qty } : l));
}

export function removeLine(lines: CartLine[], key: string): CartLine[] {
  return lines.filter((l) => lineKey(l) !== key);
}

export function totals(lines: CartLine[]) {
  return {
    items: lines.reduce((n, l) => n + l.qty, 0),
    subtotal: lines.reduce((n, l) => n + l.qty * l.unitPrice, 0),
  };
}

const isStr = (v: unknown): v is string => typeof v === "string";
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** Reads stored lines defensively: storage can hold anything (old versions, edits). */
export function parseLines(raw: string | null): CartLine[] {
  if (!raw) return [];
  try {
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    return data
      .filter(
        (l): l is CartLine =>
          l &&
          isStr(l.productId) &&
          (l.variantId === null || isStr(l.variantId)) &&
          isStr(l.slug) &&
          isStr(l.name) &&
          (l.variantName === null || isStr(l.variantName)) &&
          isStr(l.sku) &&
          isStr(l.imageUrl) &&
          isStr(l.unit) &&
          [l.unitPrice, l.qty, l.minOrderQty, l.maxQty].every(isNum),
      )
      .slice(0, MAX_LINES);
  } catch {
    return [];
  }
}

export type ServerLine = {
  productId: string;
  variantId: string | null;
  unitPrice: number;
  qty: number;
  stockQty: number;
  minOrderQty: number;
};

/**
 * Brings the device cart in line with the server's answer: new prices and stock, cut
 * quantities, and lines that are sold out or no longer sold removed.
 */
export function applyServerLines(lines: CartLine[], server: ServerLine[]): CartLine[] {
  const byKey = new Map(server.map((s) => [lineKey(s), s]));
  return lines.flatMap((l) => {
    const s = byKey.get(lineKey(l));
    if (!s || s.qty <= 0) return [];
    return [
      { ...l, unitPrice: s.unitPrice, qty: s.qty, maxQty: s.stockQty, minOrderQty: s.minOrderQty },
    ];
  });
}

/** The part of the cart the server needs. */
export const toCartInput = (lines: CartLine[]) =>
  lines.map(({ productId, variantId, qty, unitPrice }) => ({
    productId,
    variantId,
    qty,
    unitPrice,
  }));
