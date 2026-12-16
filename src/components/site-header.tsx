import Link from "next/link";

import type { Branch } from "@/lib/branches";

import { BranchMenu } from "./branch-menu";
import { CartLink } from "./cart-link";
import { SearchIcon } from "./icons";
import { HeaderLinks } from "./nav";
import { Wordmark } from "./wordmark";

const frame =
  "sticky top-0 z-20 border-b border-line/80 bg-paper/95 backdrop-blur supports-[backdrop-filter]:bg-paper/85";
const row = "mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 md:h-16 md:px-6";

export function SiteHeader({ branch }: { branch: Branch }) {
  return (
    <header className={frame}>
      <div className={row}>
        <Link href={`/${branch.code}`} aria-label={`Beranda ${branch.name}`}>
          <Wordmark />
        </Link>
        <HeaderLinks branch={branch.code} />
        <div className="flex items-center gap-1.5">
          <Link
            href={`/${branch.code}/cari`}
            aria-label="Cari produk"
            className="grid size-9 place-items-center rounded-full text-ink-soft hover:bg-cream md:hidden"
          >
            <SearchIcon />
          </Link>
          <CartLink branch={branch.code} />
          <BranchMenu current={branch.code} />
        </div>
      </div>
    </header>
  );
}

/** Same frame while the branch resolves, so nothing jumps. */
export function SiteHeaderFallback() {
  return (
    <header className={frame}>
      <div className={row}>
        <Wordmark />
      </div>
    </header>
  );
}
