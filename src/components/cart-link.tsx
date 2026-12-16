"use client";

import Link from "next/link";

import { totals } from "@/lib/cart/lines";
import { useCart } from "@/lib/cart/store";

import { BagIcon } from "./icons";

function Badge({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <span className="absolute -top-1 -right-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-accent px-1 text-[10px] leading-none font-semibold text-paper tabular-nums">
      {count > 99 ? "99+" : count}
    </span>
  );
}

export function useCartCount(branch: string) {
  return totals(useCart(branch)).items;
}

/** Cart icon with item count in the header, from tablet width up (phones use the tab bar). */
export function CartLink({ branch }: { branch: string }) {
  const count = useCartCount(branch);
  return (
    <Link
      href={`/${branch}/keranjang`}
      aria-label={count ? `Keranjang, ${count} barang` : "Keranjang"}
      className="relative hidden size-9 place-items-center rounded-full text-ink-soft hover:bg-cream md:grid"
    >
      <span className="relative">
        <BagIcon />
        <Badge count={count} />
      </span>
    </Link>
  );
}

export function CartTabIcon({ branch, className }: { branch: string; className?: string }) {
  const count = useCartCount(branch);
  return (
    <span className="relative">
      <BagIcon className={className} />
      <Badge count={count} />
    </span>
  );
}
