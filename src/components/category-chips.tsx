import Link from "next/link";

import { displayName } from "@/lib/format";
import type { CategorySummary } from "@/lib/storefront/queries";

export function CategoryChips({
  categories,
  branch,
  active,
  showAll = true,
}: {
  categories: CategorySummary[];
  branch: string;
  active?: string;
  showAll?: boolean;
}) {
  const chip = "shrink-0 rounded-full border px-4 py-2 text-[13px] whitespace-nowrap transition";
  const idle = "border-line text-ink-soft hover:border-sand hover:bg-cream";
  const on = "border-ink bg-ink text-paper";
  return (
    <ul className="scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0">
      {showAll && (
        <li>
          <Link
            href={`/${branch}/produk`}
            aria-current={active === undefined ? "page" : undefined}
            className={`${chip} ${active === undefined ? on : idle} block`}
          >
            Semua
          </Link>
        </li>
      )}
      {categories.map((c) => (
        <li key={c.id}>
          <Link
            href={`/${branch}/kategori/${c.slug}`}
            aria-current={active === c.slug ? "page" : undefined}
            className={`${chip} ${active === c.slug ? on : idle} block`}
          >
            {displayName(c.name)}
          </Link>
        </li>
      ))}
    </ul>
  );
}
