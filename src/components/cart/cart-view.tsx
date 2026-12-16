"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";

import { checkCart, placeOrder, type PlaceOrderResult } from "@/app/[toko]/keranjang/actions";
import { applyServerLines, lineKey, toCartInput, totals, type CartLine } from "@/lib/cart/lines";
import { cart, useCart } from "@/lib/cart/store";
import { displayName, formatRupiah } from "@/lib/format";
import type { CartIssue } from "@/lib/orders/checkout";

import { ImagePlaceholder } from "../image-placeholder";
import { CheckoutForm } from "./checkout-form";

type Success = Extract<PlaceOrderResult, { ok: true }>;

export function CartView({
  branch,
  branchName,
  canOrder,
}: {
  branch: string;
  branchName: string;
  canOrder: boolean;
}) {
  const lines = useCart(branch);
  const [issues, setIssues] = useState<CartIssue[]>([]);
  const [success, setSuccess] = useState<Success | null>(null);
  const [checking, startCheck] = useTransition();
  const checked = useRef(false);

  // Once per visit: refresh prices and stock of what was put in the cart earlier.
  useEffect(() => {
    if (checked.current || lines.length === 0) return;
    checked.current = true;
    startCheck(async () => {
      const result = await checkCart(branch, toCartInput(lines));
      if (!result.ok) return;
      cart.replace(branch, applyServerLines(lines, result.lines));
      setIssues(result.issues);
    });
  }, [branch, lines]);

  if (success) return <OrderSent success={success} branch={branch} branchName={branchName} />;

  if (lines.length === 0) {
    return (
      <div className="space-y-5 rounded-md bg-cream px-6 py-12 text-center">
        {issues.length > 0 && <IssueList issues={issues} />}
        <p className="text-ink-soft">Keranjang masih kosong.</p>
        <Link
          href={`/${branch}/produk`}
          className="inline-block rounded-full bg-accent px-6 py-3 text-sm font-medium text-paper hover:bg-accent-strong"
        >
          Lihat produk
        </Link>
      </div>
    );
  }

  const { items, subtotal } = totals(lines);

  return (
    <div className="space-y-8">
      {issues.length > 0 && <IssueList issues={issues} />}

      <ul className="divide-y divide-line border-y border-line" aria-busy={checking}>
        {lines.map((line) => (
          <CartRow key={lineKey(line)} line={line} branch={branch} />
        ))}
      </ul>

      <dl className="space-y-2 text-sm">
        <div className="flex justify-between">
          <dt className="text-ink-soft">Subtotal ({items} barang)</dt>
          <dd className="font-semibold tabular-nums">{formatRupiah(subtotal)}</dd>
        </div>
        <div className="flex justify-between text-muted">
          <dt>Ongkir</dt>
          <dd>dikonfirmasi admin lewat WhatsApp</dd>
        </div>
      </dl>

      <CheckoutForm
        branchName={branchName}
        canOrder={canOrder}
        subtotal={subtotal}
        busy={checking}
        onSubmit={async (customer) => {
          const result = await placeOrder(branch, toCartInput(lines), customer);
          if (result.ok) {
            cart.clear(branch);
            setIssues([]);
            setSuccess(result);
            window.scrollTo({ top: 0 });
          } else if (result.lines) {
            cart.replace(branch, applyServerLines(lines, result.lines));
            setIssues(result.issues ?? []);
            window.scrollTo({ top: 0, behavior: "smooth" });
          }
          return result;
        }}
      />
    </div>
  );
}

function IssueList({ issues }: { issues: CartIssue[] }) {
  return (
    <div
      role="status"
      className="rounded-md border border-warn/30 bg-warn/5 px-4 py-3 text-sm text-warn"
    >
      <p className="mb-1 font-medium">Keranjang sudah disesuaikan:</p>
      <ul className="list-disc space-y-0.5 pl-5">
        {issues.map((i) => (
          <li key={`${i.productId}:${i.variantId}:${i.kind}`}>{i.message}</li>
        ))}
      </ul>
    </div>
  );
}

function CartRow({ line, branch }: { line: CartLine; branch: string }) {
  const key = lineKey(line);
  const name = displayName(line.name);
  return (
    <li className="flex gap-4 py-4">
      <Link
        href={`/${branch}/produk/${line.slug}`}
        className="relative aspect-[3/4] w-20 shrink-0 overflow-hidden rounded-sm bg-cream"
      >
        {line.imageUrl ? (
          <Image
            src={line.imageUrl}
            alt={name}
            fill
            sizes="80px"
            unoptimized={!line.optimize}
            className="object-cover"
          />
        ) : (
          <ImagePlaceholder />
        )}
      </Link>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <Link
          href={`/${branch}/produk/${line.slug}`}
          className="text-sm leading-snug hover:underline"
        >
          {name}
        </Link>
        {line.variantName && (
          <span className="text-xs text-muted">Warna {displayName(line.variantName)}</span>
        )}
        <span className="text-sm font-semibold tabular-nums">{formatRupiah(line.unitPrice)}</span>
        <div className="mt-auto flex items-center justify-between pt-2">
          <div className="flex h-9 items-center rounded-full border border-line">
            <button
              type="button"
              aria-label={`Kurangi ${name}`}
              disabled={line.qty <= line.minOrderQty}
              onClick={() => cart.setQty(branch, key, line.qty - 1)}
              className="grid size-9 place-items-center disabled:text-line"
            >
              −
            </button>
            <span className="w-7 text-center text-sm tabular-nums">{line.qty}</span>
            <button
              type="button"
              aria-label={`Tambah ${name}`}
              disabled={line.qty >= line.maxQty}
              onClick={() => cart.setQty(branch, key, line.qty + 1)}
              className="grid size-9 place-items-center disabled:text-line"
            >
              +
            </button>
          </div>
          <button
            type="button"
            onClick={() => cart.remove(branch, key)}
            className="text-xs text-muted underline-offset-4 hover:text-ink hover:underline"
          >
            Hapus
          </button>
        </div>
        {line.qty >= line.maxQty && line.maxQty <= 3 && (
          <span className="text-xs text-warn">Stok tinggal {line.maxQty}</span>
        )}
      </div>
    </li>
  );
}

function OrderSent({
  success,
  branch,
  branchName,
}: {
  success: Success;
  branch: string;
  branchName: string;
}) {
  return (
    <div className="space-y-6">
      <div className="space-y-2 rounded-md bg-accent-soft px-5 py-5">
        <p className="text-sm text-accent-strong">Kode pesanan</p>
        <p className="font-serif text-2xl tracking-wide">{success.code}</p>
        <p className="text-sm leading-relaxed text-ink-soft">
          Satu langkah lagi: kirim pesan ini ke WhatsApp {branchName}. Admin akan mengonfirmasi
          stok, ongkir, dan cara bayar.
        </p>
      </div>
      <a
        href={success.waUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="flex h-12 items-center justify-center rounded-full bg-accent px-6 text-sm font-medium text-paper hover:bg-accent-strong"
      >
        Kirim lewat WhatsApp
      </a>
      <details className="rounded-md border border-line px-4 py-3 text-sm">
        <summary className="cursor-pointer text-ink-soft">Lihat isi pesan</summary>
        <pre className="mt-3 font-sans text-xs leading-relaxed whitespace-pre-wrap text-ink-soft">
          {success.message}
        </pre>
      </details>
      <Link
        href={`/${branch}`}
        className="block text-center text-sm text-ink-soft underline underline-offset-4"
      >
        Kembali belanja
      </Link>
    </div>
  );
}
