import Link from "next/link";

import type { SortKey } from "@/lib/storefront/queries";

const SORT_LABELS: Record<SortKey, string> = {
  terbaru: "Terbaru",
  termurah: "Harga terendah",
  termahal: "Harga tertinggi",
};

export type ListingState = { sort: SortKey; inStockOnly: boolean; page: number };

/** Query string for a listing state; defaults are left out so URLs stay short. */
export function listingHref(basePath: string, state: ListingState): string {
  const qs = new URLSearchParams();
  if (state.sort !== "terbaru") qs.set("urut", state.sort);
  if (state.inStockOnly) qs.set("tersedia", "1");
  if (state.page > 1) qs.set("hal", String(state.page));
  const s = qs.toString();
  return s ? `${basePath}?${s}` : basePath;
}

export function ListingControls({
  basePath,
  state,
  total,
}: {
  basePath: string;
  state: ListingState;
  total: number;
}) {
  const pill =
    "shrink-0 rounded-full border px-3.5 py-1.5 text-[13px] whitespace-nowrap transition";
  return (
    <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
      <p className="text-sm text-muted" aria-live="polite">
        {total} produk
      </p>
      <div className="scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:px-0">
        <Link
          href={listingHref(basePath, { ...state, inStockOnly: !state.inStockOnly, page: 1 })}
          aria-pressed={state.inStockOnly}
          className={`${pill} ${
            state.inStockOnly
              ? "border-accent bg-accent-soft text-accent-strong"
              : "border-line text-ink-soft hover:bg-cream"
          }`}
        >
          {state.inStockOnly ? "✓ " : ""}Hanya yang tersedia
        </Link>
        <span className="mx-1 w-px shrink-0 bg-line" aria-hidden="true" />
        {(Object.keys(SORT_LABELS) as SortKey[]).map((key) => (
          <Link
            key={key}
            href={listingHref(basePath, { ...state, sort: key, page: 1 })}
            aria-current={state.sort === key ? "true" : undefined}
            className={`${pill} ${
              state.sort === key
                ? "border-ink text-ink"
                : "border-transparent text-ink-soft hover:bg-cream"
            }`}
          >
            {SORT_LABELS[key]}
          </Link>
        ))}
      </div>
    </div>
  );
}

export function Pagination({
  basePath,
  state,
  pageCount,
}: {
  basePath: string;
  state: ListingState;
  pageCount: number;
}) {
  if (pageCount <= 1) return null;
  const link = "rounded-full border border-line px-5 py-2.5 text-sm transition hover:bg-cream";
  return (
    <nav aria-label="Halaman" className="mt-12 flex items-center justify-center gap-4">
      {state.page > 1 ? (
        <Link
          href={listingHref(basePath, { ...state, page: state.page - 1 })}
          className={link}
          rel="prev"
        >
          Sebelumnya
        </Link>
      ) : (
        <span className={`${link} pointer-events-none opacity-40`}>Sebelumnya</span>
      )}
      <span className="text-sm text-muted tabular-nums">
        {state.page} / {pageCount}
      </span>
      {state.page < pageCount ? (
        <Link
          href={listingHref(basePath, { ...state, page: state.page + 1 })}
          className={link}
          rel="next"
        >
          Berikutnya
        </Link>
      ) : (
        <span className={`${link} pointer-events-none opacity-40`}>Berikutnya</span>
      )}
    </nav>
  );
}
