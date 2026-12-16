import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { ChevronRight } from "@/components/icons";
import { Gallery, type GalleryImage } from "@/components/product/gallery";
import {
  PurchasePanel,
  type PanelProduct,
  type PanelVariant,
} from "@/components/product/purchase-panel";
import { SelectionProvider } from "@/components/product/selection";
import { ProductRail } from "@/components/product-rail";
import { Container, SectionHeading } from "@/components/section";
import type { Branch } from "@/lib/branches";
import { displayName, effectivePrice, excerpt } from "@/lib/format";
import { branchFrom } from "@/lib/storefront/branch-params";
import { getFeatured, getProduct, getProductFresh, getStore } from "@/lib/storefront/data";
import { canOptimize } from "@/lib/storefront/images";
import { refreshStockIfStale } from "@/lib/storefront/live-stock";
import type { ProductDetail } from "@/lib/storefront/queries";
import { siteUrl } from "@/lib/site";

type Props = PageProps<"/[toko]/produk/[slug]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const branch = await branchFrom(params);
  const { slug } = await params;
  const product = await getProduct(branch.tenant, slug);
  if (!product) return {};
  const name = displayName(product.name);
  const description =
    excerpt(product.description) || `${name} dari ${branch.name}. Cek warna dan stoknya.`;
  return {
    title: name,
    description,
    alternates: { canonical: `/${branch.code}/produk/${product.slug}` },
    openGraph: {
      title: name,
      description,
      images: product.imageUrl ? [{ url: product.imageUrl, alt: name }] : undefined,
    },
  };
}

export default function ProductPage({ params }: Props) {
  return (
    <Suspense fallback={<ProductSkeleton />}>
      <Product params={params} />
    </Suspense>
  );
}

async function Product({ params }: { params: Props["params"] }) {
  const branch = await branchFrom(params);
  const { slug } = await params;
  const [product, store] = await Promise.all([
    getProduct(branch.tenant, slug),
    getStore(branch.tenant),
  ]);
  if (!product) notFound();

  const name = displayName(product.name);
  const url = new URL(`/${branch.code}/produk/${product.slug}`, siteUrl()).toString();

  return (
    <>
      <Container className="pt-4 md:pt-8">
        <Breadcrumb branch={branch} product={product} />
      </Container>
      <SelectionProvider initial={product.variants.length === 1 ? product.variants[0].id : null}>
        <div className="mx-auto grid w-full max-w-6xl gap-6 md:grid-cols-2 md:gap-10 md:px-6 lg:gap-16">
          <Gallery images={galleryImages(product)} name={name} />
          <div className="space-y-6 px-4 md:px-0 md:pt-2">
            <div className="space-y-1.5">
              <h1 className="font-serif text-[1.75rem] leading-tight font-normal tracking-tight md:text-4xl">
                {name}
              </h1>
              {product.sku && <p className="text-xs text-muted">Kode {product.sku}</p>}
            </div>
            <Suspense
              fallback={
                <PurchasePanel
                  product={panelProduct(product, url)}
                  variants={panelVariants(product)}
                  whatsappNumber={store?.whatsappNumber ?? null}
                  pending
                />
              }
            >
              <LivePurchase
                branch={branch}
                slug={product.slug}
                cached={product}
                url={url}
                whatsappNumber={store?.whatsappNumber ?? null}
              />
            </Suspense>
            <Details product={product} />
          </div>
        </div>
      </SelectionProvider>
      <Container className="pt-14">
        <Suspense fallback={null}>
          <Related branch={branch} product={product} />
        </Suspense>
      </Container>
      <script
        type="application/ld+json"
        // JSON-LD for search engines; "<" is escaped so the data cannot close the tag.
        dangerouslySetInnerHTML={{ __html: jsonLd(product, url).replace(/</g, "\\u003c") }}
      />
    </>
  );
}

/** Stock checked against KodeOne (at most once a minute per product), read without cache. */
async function LivePurchase({
  branch,
  slug,
  cached,
  url,
  whatsappNumber,
}: {
  branch: Branch;
  slug: string;
  cached: ProductDetail;
  url: string;
  whatsappNumber: string | null;
}) {
  // Per request, never prerendered: it may call KodeOne and reads the clock.
  await connection();
  await refreshStockIfStale(branch.tenant, cached);
  const product = await getProductFresh(branch.tenant, slug);
  if (!product) {
    return (
      <p className="rounded-md bg-cream px-4 py-3 text-sm text-ink-soft">
        Produk ini sudah tidak dijual di {branch.name}.
      </p>
    );
  }
  return (
    <PurchasePanel
      product={panelProduct(product, url)}
      variants={panelVariants(product)}
      whatsappNumber={whatsappNumber}
      checkedNote={checkedNote(product.stockCheckedAt)}
    />
  );
}

const timeFormat = new Intl.DateTimeFormat("id-ID", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Makassar",
});

function checkedNote(at: Date | null): string | undefined {
  if (!at) return undefined;
  const minutes = Math.round((Date.now() - at.getTime()) / 60_000);
  if (minutes < 2) return "stok baru dicek";
  return `stok dicek pukul ${timeFormat.format(at)} WITA`;
}

function galleryImages(product: ProductDetail): GalleryImage[] {
  const list = product.images.length
    ? [...product.images].sort(
        (a, b) =>
          Number(b.url === product.imageUrl) - Number(a.url === product.imageUrl) ||
          Number(a.variantId !== null) - Number(b.variantId !== null),
      )
    : product.imageUrl
      ? [{ url: product.imageUrl, variantId: null }]
      : [];
  const seen = new Set<string>();
  return list
    .filter((i) => !seen.has(i.url) && seen.add(i.url))
    .map((i) => ({ url: i.url, variantId: i.variantId, optimize: canOptimize(i.url) }));
}

function panelProduct(product: ProductDetail, url: string): PanelProduct {
  return {
    name: product.name,
    url,
    price: product.price,
    onlinePrice: product.onlinePrice,
    stockQty: product.stockQty,
    inStock: product.inStock,
    minOrderQty: product.minOrderQty,
    unit: product.unit,
  };
}

function panelVariants(product: ProductDetail): PanelVariant[] {
  return product.variants.map((v) => {
    const photo = product.images.find((i) => i.variantId === v.id);
    return {
      ...v,
      thumb: photo ? { url: photo.url, optimize: canOptimize(photo.url) } : null,
    };
  });
}

function Breadcrumb({ branch, product }: { branch: Branch; product: ProductDetail }) {
  return (
    <nav aria-label="Lokasi halaman" className="mb-4 text-xs text-muted">
      <ol className="flex flex-wrap items-center gap-1">
        <li>
          <Link href={`/${branch.code}`} className="hover:text-ink">
            Beranda
          </Link>
        </li>
        <li aria-hidden="true">
          <ChevronRight className="size-3" />
        </li>
        <li>
          {product.category ? (
            <Link
              href={`/${branch.code}/kategori/${product.category.slug}`}
              className="hover:text-ink"
            >
              {displayName(product.category.name)}
            </Link>
          ) : (
            <Link href={`/${branch.code}/produk`} className="hover:text-ink">
              Semua produk
            </Link>
          )}
        </li>
      </ol>
    </nav>
  );
}

function Details({ product }: { product: ProductDetail }) {
  const rows = [
    product.category && ["Kategori", displayName(product.category.name)],
    product.weightGrams && ["Berat", `${product.weightGrams} gram`],
    ["Satuan", product.unit],
  ].filter(Boolean) as [string, string][];
  return (
    <div className="space-y-6 border-t border-line pt-6">
      {product.description.trim() && (
        <section>
          <h2 className="mb-2 text-sm font-medium">Deskripsi</h2>
          <p className="text-sm leading-relaxed whitespace-pre-line text-ink-soft">
            {product.description.trim()}
          </p>
        </section>
      )}
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-muted">{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

async function Related({ branch, product }: { branch: Branch; product: ProductDetail }) {
  if (!product.category) return null;
  const products = await getFeatured(branch.tenant, {
    categoryId: product.category.id,
    excludeId: product.id,
    limit: 10,
  });
  if (products.length === 0) return null;
  return (
    <section>
      <SectionHeading
        title={`${displayName(product.category.name)} lainnya`}
        href={`/${branch.code}/kategori/${product.category.slug}`}
      />
      <ProductRail products={products} branch={branch.code} />
    </section>
  );
}

function jsonLd(product: ProductDetail, url: string): string {
  const prices = product.variants.length
    ? product.variants.map((v) => effectivePrice(v))
    : [effectivePrice(product)];
  const available = product.variants.length
    ? product.variants.some((v) => v.inStock && v.stockQty > 0)
    : product.inStock;
  const availability = `https://schema.org/${available ? "InStock" : "OutOfStock"}`;
  const images = [product.imageUrl, ...product.images.map((i) => i.url)].filter(
    (u, i, all) => u && all.indexOf(u) === i,
  );
  return JSON.stringify({
    "@context": "https://schema.org",
    "@type": "Product",
    name: displayName(product.name),
    sku: product.sku || undefined,
    description: excerpt(product.description, 500) || undefined,
    image: images.length ? images.slice(0, 6) : undefined,
    brand: { "@type": "Brand", name: "Faradiba" },
    category: product.category ? displayName(product.category.name) : undefined,
    offers:
      prices.length > 1
        ? {
            "@type": "AggregateOffer",
            priceCurrency: "IDR",
            lowPrice: Math.min(...prices),
            highPrice: Math.max(...prices),
            offerCount: prices.length,
            availability,
            url,
          }
        : { "@type": "Offer", priceCurrency: "IDR", price: prices[0], availability, url },
  });
}

function ProductSkeleton() {
  return (
    <div className="mx-auto grid w-full max-w-6xl gap-6 pt-12 md:grid-cols-2 md:gap-10 md:px-6">
      <div className="aspect-[3/4] animate-pulse bg-cream md:rounded-sm" />
      <div className="space-y-4 px-4 md:px-0">
        <div className="h-9 w-3/4 rounded bg-cream" />
        <div className="h-6 w-1/3 rounded bg-cream" />
        <div className="h-24 rounded bg-cream" />
      </div>
    </div>
  );
}
