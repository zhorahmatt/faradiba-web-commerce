import Image from "next/image";
import Link from "next/link";

import { displayName } from "@/lib/format";
import { canOptimize } from "@/lib/storefront/images";
import type { ProductCard as Card } from "@/lib/storefront/queries";

import { ImagePlaceholder } from "./image-placeholder";
import { Price } from "./price";

export function ProductCard({
  product,
  branch,
  priority = false,
  sizes = "(min-width: 1024px) 22vw, (min-width: 768px) 30vw, 46vw",
}: {
  product: Card;
  branch: string;
  priority?: boolean;
  sizes?: string;
}) {
  const name = displayName(product.name);
  return (
    <Link href={`/${branch}/produk/${product.slug}`} className="group flex flex-col gap-2.5">
      <div className="relative aspect-[3/4] overflow-hidden rounded-sm bg-cream">
        {product.imageUrl ? (
          <Image
            src={product.imageUrl}
            alt={name}
            fill
            sizes={sizes}
            preload={priority}
            unoptimized={!canOptimize(product.imageUrl)}
            className={`object-cover transition duration-500 group-hover:scale-[1.03] ${
              product.inStock ? "" : "opacity-60 grayscale-[35%]"
            }`}
          />
        ) : (
          <ImagePlaceholder />
        )}
        {!product.inStock && (
          <span className="absolute top-2 left-2 rounded-full bg-paper/90 px-2.5 py-1 text-[11px] font-medium tracking-wide text-ink-soft">
            Habis
          </span>
        )}
      </div>
      <div className="flex flex-col gap-0.5 px-0.5">
        <h3 className="line-clamp-2 text-[13px] leading-snug text-ink">{name}</h3>
        <Price
          min={product.priceMin}
          max={product.priceMax}
          className="text-[13px] font-semibold text-ink"
        />
        {product.hasVariants && product.variantCount > 1 && (
          <span className="text-xs text-muted">{product.variantCount} warna</span>
        )}
      </div>
    </Link>
  );
}

export function ProductGrid({ products, branch }: { products: Card[]; branch: string }) {
  return (
    <ul className="grid grid-cols-2 gap-x-3 gap-y-7 md:grid-cols-3 lg:grid-cols-4 lg:gap-x-5">
      {products.map((p, i) => (
        <li key={p.id}>
          <ProductCard product={p} branch={branch} priority={i < 2} />
        </li>
      ))}
    </ul>
  );
}

export function ProductGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <ul
      aria-hidden="true"
      className="grid grid-cols-2 gap-x-3 gap-y-7 md:grid-cols-3 lg:grid-cols-4 lg:gap-x-5"
    >
      {Array.from({ length: count }, (_, i) => (
        <li key={i} className="flex flex-col gap-2.5">
          <div className="aspect-[3/4] animate-pulse rounded-sm bg-cream" />
          <div className="h-3 w-4/5 rounded bg-cream" />
          <div className="h-3 w-1/3 rounded bg-cream" />
        </li>
      ))}
    </ul>
  );
}
