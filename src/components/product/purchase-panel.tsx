"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

import { cart } from "@/lib/cart/store";
import { displayName, effectivePrice } from "@/lib/format";

import { Price } from "../price";
import { useSelection } from "./selection";

export type PanelVariant = {
  id: string;
  name: string;
  price: number;
  onlinePrice: number | null;
  stockQty: number;
  inStock: boolean;
  thumb: { url: string; optimize: boolean } | null;
};

export type PanelProduct = {
  id: string;
  slug: string;
  sku: string;
  imageUrl: string;
  imageOptimize: boolean;
  name: string;
  price: number;
  onlinePrice: number | null;
  stockQty: number;
  inStock: boolean;
  minOrderQty: number;
  unit: string;
};

const LOW_STOCK = 3;

function stockLabel(inStock: boolean, qty: number): { text: string; tone: "ok" | "low" | "out" } {
  if (!inStock || qty <= 0) return { text: "Habis", tone: "out" };
  if (qty <= LOW_STOCK) return { text: `Sisa ${qty}`, tone: "low" };
  return { text: "Tersedia", tone: "ok" };
}

const toneClass = { ok: "text-accent", low: "text-warn", out: "text-muted" };

/**
 * Colour, quantity and the order button. `pending` renders the same layout from cached
 * data while the live stock check runs, with the controls disabled.
 */
export function PurchasePanel({
  branch,
  product,
  variants,
  checkedNote,
  pending = false,
}: {
  branch: string;
  product: PanelProduct;
  variants: PanelVariant[];
  checkedNote?: string;
  pending?: boolean;
}) {
  const { variantId, select } = useSelection();
  const selected = variants.find((v) => v.id === variantId) ?? null;
  const [qty, setQty] = useState(product.minOrderQty);
  const [added, setAdded] = useState<"ok" | "full" | null>(null);

  const prices = variants.length
    ? variants.map((v) => effectivePrice(v))
    : [effectivePrice(product)];
  const priceMin = selected ? effectivePrice(selected) : Math.min(...prices);
  const priceMax = selected ? priceMin : Math.max(...prices);

  const stock = selected
    ? stockLabel(selected.inStock, selected.stockQty)
    : variants.length
      ? null
      : stockLabel(product.inStock, product.stockQty);
  const maxQty = selected ? selected.stockQty : variants.length ? 0 : product.stockQty;
  const needsColour = variants.length > 0 && !selected;
  const canOrder =
    !pending && !needsColour && stock?.tone !== "out" && maxQty >= product.minOrderQty;
  const quantity = Math.min(
    Math.max(qty, product.minOrderQty),
    Math.max(maxQty, product.minOrderQty),
  );

  const addToCart = () => {
    const ok = cart.add(branch, {
      productId: product.id,
      variantId: selected?.id ?? null,
      slug: product.slug,
      name: product.name,
      variantName: selected?.name ?? null,
      sku: product.sku,
      imageUrl: selected?.thumb?.url ?? product.imageUrl,
      optimize: selected?.thumb ? selected.thumb.optimize : product.imageOptimize,
      unitPrice: priceMin,
      qty: quantity,
      minOrderQty: product.minOrderQty,
      maxQty,
      unit: product.unit,
    });
    setAdded(ok ? "ok" : "full");
  };

  return (
    <div className="space-y-6" aria-busy={pending}>
      <Price min={priceMin} max={priceMax} className="text-xl font-semibold" />

      {variants.length > 0 && (
        <fieldset>
          <legend className="mb-3 text-sm">
            <span className="text-muted">Warna: </span>
            <span className="font-medium">
              {selected ? displayName(selected.name) : "pilih salah satu"}
            </span>
          </legend>
          <div className="flex flex-wrap gap-2">
            {variants.map((v) => {
              const out = !v.inStock || v.stockQty <= 0;
              const active = v.id === variantId;
              return (
                <button
                  key={v.id}
                  type="button"
                  disabled={pending}
                  onClick={() => {
                    select(active ? null : v.id);
                    setAdded(null);
                  }}
                  aria-pressed={active}
                  className={`flex items-center gap-2 rounded-full border py-1 pr-3.5 text-[13px] transition disabled:cursor-wait ${
                    v.thumb ? "pl-1" : "pl-3.5"
                  } ${active ? "border-ink bg-ink/[0.04] ring-1 ring-ink" : "border-line hover:border-sand"} ${
                    out ? "text-muted" : "text-ink"
                  }`}
                >
                  {v.thumb && (
                    <span className="relative size-7 shrink-0 overflow-hidden rounded-full bg-cream">
                      <Image
                        src={v.thumb.url}
                        alt=""
                        fill
                        sizes="28px"
                        unoptimized={!v.thumb.optimize}
                        className={`object-cover ${out ? "opacity-50" : ""}`}
                      />
                    </span>
                  )}
                  <span className={out ? "line-through decoration-muted/60" : ""}>
                    {displayName(v.name)}
                  </span>
                  {out && <span className="sr-only">(habis)</span>}
                </button>
              );
            })}
          </div>
        </fieldset>
      )}

      <div className="flex min-h-5 items-center gap-2 text-sm">
        {stock ? (
          <span className={`font-medium ${toneClass[stock.tone]}`}>{stock.text}</span>
        ) : (
          <span className="text-muted">
            {variants.some((v) => v.inStock && v.stockQty > 0)
              ? "Pilih warna untuk melihat stok"
              : "Semua warna habis"}
          </span>
        )}
        {(pending || checkedNote) && (
          <span className="text-xs text-muted">· {pending ? "mengecek stok…" : checkedNote}</span>
        )}
      </div>

      <div className="flex items-center gap-3">
        <div className="flex h-12 items-center rounded-full border border-line">
          <button
            type="button"
            aria-label="Kurangi jumlah"
            disabled={!canOrder || quantity <= product.minOrderQty}
            onClick={() => setQty(quantity - 1)}
            className="grid size-12 place-items-center text-lg disabled:text-line"
          >
            −
          </button>
          <span className="w-8 text-center tabular-nums" aria-live="polite">
            <span className="sr-only">Jumlah </span>
            {quantity}
          </span>
          <button
            type="button"
            aria-label="Tambah jumlah"
            disabled={!canOrder || quantity >= maxQty}
            onClick={() => setQty(quantity + 1)}
            className="grid size-12 place-items-center text-lg disabled:text-line"
          >
            +
          </button>
        </div>
        <button
          type="button"
          disabled={!canOrder}
          onClick={addToCart}
          className="h-12 flex-1 rounded-full bg-accent px-6 text-sm font-medium text-paper transition hover:bg-accent-strong disabled:bg-ink/10 disabled:text-ink-soft"
        >
          {pending
            ? "Mengecek stok…"
            : needsColour
              ? "Pilih warna dulu"
              : stock?.tone === "out"
                ? "Stok habis"
                : "Tambah ke keranjang"}
        </button>
      </div>
      <div aria-live="polite">
        {added === "ok" && (
          <p className="flex items-center justify-between rounded-md bg-accent-soft px-4 py-3 text-sm text-accent-strong">
            Masuk keranjang.
            <Link
              href={`/${branch}/keranjang`}
              className="font-medium underline underline-offset-4"
            >
              Lihat keranjang
            </Link>
          </p>
        )}
        {added === "full" && (
          <p className="rounded-md bg-cream px-4 py-3 text-sm text-ink-soft">
            Tidak bisa menambah lagi: jumlahnya sudah sebanyak stok, atau keranjang sudah penuh.
          </p>
        )}
      </div>
      {product.minOrderQty > 1 && (
        <p className="text-xs text-muted">
          Minimal pembelian {product.minOrderQty} {product.unit}.
        </p>
      )}
    </div>
  );
}
