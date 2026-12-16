const rupiah = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
  minimumFractionDigits: 0,
});

/** "Rp 165.000" (Intl writes a no-break space after "Rp"). */
export function formatRupiah(value: number): string {
  return rupiah.format(value).replace(/ /g, " ");
}

/** The price a customer pays: the online price when the store set one. */
export function effectivePrice(p: { price: number; onlinePrice: number | null }): number {
  return p.onlinePrice ?? p.price;
}

const KEEP_UPPER = new Set(["XL", "XXL", "XXXL", "L", "M", "S", "XS", "CP", "SS", "PCS"]);

/**
 * Store data is typed at the till in capitals ("MUKENA NAGITA"); the site shows
 * "Mukena Nagita". Tokens with digits (SKU-like "M69") and size codes stay as they are.
 */
export function displayName(raw: string): string {
  return raw
    .trim()
    .replace(/\s+/g, " ")
    .split(" ")
    .map((word) => {
      const upper = word.toUpperCase();
      if (/\d/.test(word) || KEEP_UPPER.has(upper)) return upper;
      return word
        .toLowerCase()
        .replace(/(^|[-/(&])(\p{L})/gu, (_, sep: string, ch: string) => sep + ch.toUpperCase());
    })
    .join(" ");
}

/** Short plain-text summary for meta descriptions. */
export function excerpt(text: string, max = 155): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  return `${cut.slice(0, cut.lastIndexOf(" ") > 80 ? cut.lastIndexOf(" ") : cut.length)}…`;
}
