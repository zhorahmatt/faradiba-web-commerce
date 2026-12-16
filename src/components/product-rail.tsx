import type { ProductCard as Card } from "@/lib/storefront/queries";

import { ProductCard } from "./product-card";

/** Horizontal row of products that scrolls sideways on phones. */
export function ProductRail({ products, branch }: { products: Card[]; branch: string }) {
  return (
    <ul className="scrollbar-none -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 md:mx-0 md:grid md:grid-cols-4 md:gap-5 md:overflow-visible md:px-0 lg:grid-cols-5">
      {products.map((p) => (
        <li key={p.id} className="w-[42%] shrink-0 snap-start sm:w-[30%] md:w-auto">
          <ProductCard
            product={p}
            branch={branch}
            sizes="(min-width: 1024px) 18vw, (min-width: 768px) 23vw, 42vw"
          />
        </li>
      ))}
    </ul>
  );
}

export function ProductRailSkeleton() {
  return (
    <ul
      aria-hidden="true"
      className="-mx-4 flex gap-3 overflow-hidden px-4 md:mx-0 md:grid md:grid-cols-4 md:gap-5 md:px-0 lg:grid-cols-5"
    >
      {Array.from({ length: 5 }, (_, i) => (
        <li key={i} className="w-[42%] shrink-0 sm:w-[30%] md:w-auto">
          <div className="aspect-[3/4] animate-pulse rounded-sm bg-cream" />
          <div className="mt-2.5 h-3 w-4/5 rounded bg-cream" />
        </li>
      ))}
    </ul>
  );
}
