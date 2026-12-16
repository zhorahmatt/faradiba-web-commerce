import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { CategoryChips } from "@/components/category-chips";
import { ProductRail, ProductRailSkeleton } from "@/components/product-rail";
import { Container, SectionHeading } from "@/components/section";
import { displayName } from "@/lib/format";
import type { Branch } from "@/lib/branches";
import { branchFrom } from "@/lib/storefront/branch-params";
import { getCategories, getFeatured } from "@/lib/storefront/data";

export async function generateMetadata({ params }: PageProps<"/[toko]">): Promise<Metadata> {
  const branch = await branchFrom(params);
  return {
    title: { absolute: `${branch.name} · Mukena dan busana muslim` },
    description: `Katalog mukena, gamis, dan busana muslim ${branch.name}. Harga dan stok mengikuti toko.`,
    alternates: { canonical: `/${branch.code}` },
  };
}

export default function BranchHome({ params }: PageProps<"/[toko]">) {
  return (
    <Suspense fallback={<HomeSkeleton />}>
      <Home params={params} />
    </Suspense>
  );
}

async function Home({ params }: { params: Promise<{ toko: string }> }) {
  const branch = await branchFrom(params);
  const categories = await getCategories(branch.tenant);
  const top = categories.slice(0, 2);

  return (
    <>
      <section className="border-b border-line bg-cream/70">
        <Container className="py-10 md:py-16">
          <p className="text-xs tracking-[0.18em] text-muted uppercase">{branch.name}</p>
          <h1 className="mt-3 max-w-xl font-serif text-[2.1rem] leading-[1.1] font-normal tracking-tight md:text-5xl">
            Mukena dan busana muslim pilihan Faradiba.
          </h1>
          <p className="mt-4 max-w-md leading-relaxed text-ink-soft">
            Harga dan stok mengikuti kasir toko. Pilih warna, cek stoknya, lalu pesan.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link
              href={`/${branch.code}/produk`}
              className="rounded-full bg-accent px-6 py-3 text-sm font-medium text-paper transition hover:bg-accent-strong"
            >
              Lihat semua produk
            </Link>
            {top[0] && (
              <Link
                href={`/${branch.code}/kategori/${top[0].slug}`}
                className="rounded-full border border-ink/15 px-6 py-3 text-sm font-medium transition hover:bg-paper"
              >
                {displayName(top[0].name)}
              </Link>
            )}
          </div>
        </Container>
      </section>

      {categories.length > 0 && (
        <Container className="pt-8">
          <h2 className="sr-only">Kategori</h2>
          <CategoryChips
            categories={categories.slice(0, 10)}
            branch={branch.code}
            showAll={false}
          />
        </Container>
      )}

      <Container className="space-y-12 pt-10">
        <Rail branch={branch} title="Terbaru" href={`/${branch.code}/produk`} />
        {top.map((c) => (
          <Rail
            key={c.id}
            branch={branch}
            title={displayName(c.name)}
            href={`/${branch.code}/kategori/${c.slug}`}
            categoryId={c.id}
          />
        ))}
      </Container>
    </>
  );
}

async function Rail({
  branch,
  title,
  href,
  categoryId,
}: {
  branch: Branch;
  title: string;
  href: string;
  categoryId?: string;
}) {
  const products = await getFeatured(branch.tenant, { categoryId, limit: 10 });
  if (products.length === 0) return null;
  return (
    <section>
      <SectionHeading title={title} href={href} />
      <ProductRail products={products} branch={branch.code} />
    </section>
  );
}

function HomeSkeleton() {
  return (
    <>
      <div className="h-72 border-b border-line bg-cream/70 md:h-96" />
      <Container className="space-y-12 pt-10">
        <ProductRailSkeleton />
        <ProductRailSkeleton />
      </Container>
    </>
  );
}
