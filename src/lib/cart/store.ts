"use client";

/**
 * One cart per branch in localStorage, shared by every component through
 * useSyncExternalStore (header badge, product page, cart page) and kept in step across
 * tabs through the `storage` event.
 */
import { useSyncExternalStore } from "react";

import * as rules from "./lines";
import type { CartLine } from "./lines";

const storageKey = (branch: string) => `faradiba:keranjang:${branch}`;
const EMPTY: CartLine[] = [];
const cache = new Map<string, CartLine[]>();
const listeners = new Set<() => void>();

function read(branch: string): CartLine[] {
  const hit = cache.get(branch);
  if (hit) return hit;
  let lines = EMPTY;
  try {
    lines = rules.parseLines(window.localStorage.getItem(storageKey(branch)));
  } catch {
    // Storage blocked (private mode): the cart lives for this page only.
  }
  cache.set(branch, lines);
  return lines;
}

function write(branch: string, lines: CartLine[]) {
  cache.set(branch, lines);
  try {
    window.localStorage.setItem(storageKey(branch), JSON.stringify(lines));
  } catch {
    // Ignore: see read().
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key?.startsWith("faradiba:keranjang:")) {
      cache.clear();
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** Lines of a branch's cart; empty during server rendering. */
export function useCart(branch: string): CartLine[] {
  return useSyncExternalStore(
    subscribe,
    () => read(branch),
    () => EMPTY,
  );
}

export const cart = {
  add(branch: string, line: CartLine): boolean {
    const next = rules.addLine(read(branch), line);
    if (next) write(branch, next);
    return next !== null;
  },
  setQty(branch: string, key: string, qty: number) {
    write(branch, rules.setQty(read(branch), key, qty));
  },
  remove(branch: string, key: string) {
    write(branch, rules.removeLine(read(branch), key));
  },
  replace(branch: string, lines: CartLine[]) {
    write(branch, lines);
  },
  clear(branch: string) {
    write(branch, EMPTY);
  },
};
