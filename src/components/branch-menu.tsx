"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { BRANCHES, type BranchCode } from "@/lib/branches";

import { ChevronDown, StoreIcon } from "./icons";

/** Branch switcher in the header. Switching opens the other branch's home page. */
export function BranchMenu({ current }: { current: BranchCode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const active = BRANCHES.find((b) => b.code === current)!;

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (
        e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => setOpen((v) => !v)}
        className="flex h-9 items-center gap-1.5 rounded-full border border-line px-3 text-xs font-medium text-ink-soft transition hover:border-sand hover:bg-cream"
      >
        <StoreIcon className="size-3.5" />
        <span>
          <span className="sr-only">Cabang: </span>
          {active.short}
        </span>
        <ChevronDown className={`size-3.5 transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="absolute top-11 right-0 z-30 w-64 rounded-md border border-line bg-paper p-1.5 shadow-[0_12px_32px_-12px_rgb(41_36_30/0.25)]">
          <p className="px-3 pt-2 pb-1.5 text-[11px] tracking-wide text-muted uppercase">
            Belanja dari cabang
          </p>
          <ul>
            {BRANCHES.map((b) => (
              <li key={b.code}>
                <Link
                  href={`/${b.code}`}
                  onClick={() => setOpen(false)}
                  aria-current={b.code === current ? "true" : undefined}
                  className="flex items-center justify-between rounded px-3 py-2.5 text-sm hover:bg-cream aria-[current]:font-medium"
                >
                  {b.name}
                  {b.code === current && <span className="size-1.5 rounded-full bg-accent" />}
                </Link>
              </li>
            ))}
          </ul>
          <p className="px-3 pt-1.5 pb-2 text-xs leading-relaxed text-muted">
            Harga dan stok bisa berbeda di tiap cabang.
          </p>
        </div>
      )}
    </div>
  );
}
