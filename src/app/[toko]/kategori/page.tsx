import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { ChevronRight } from "@/components/icons";
import { Container } from "@/components/section";
import { displayName } from "@/lib/format";
import { branchFrom } from "@/lib/storefront/branch-params";
import { getCategories } from "@/lib/storefront/data";

export async function generateMetadata({
  params,
}: PageProps<"/[toko]/kategori">): Promise<Metadata> {
  const branch = await branchFrom(params);
  return {
    title: `Kategori · ${branch.name}`,
    alternates: { canonical: `/${branch.code}/kategori` },
  };
}

export default function Categories({ params }: PageProps<"/[toko]/kategori">) {
  return (
    <Container width="max-w-2xl" className="pt-8">
      <h1 className="mb-6 font-serif text-3xl font-normal tracking-tight">Kategori</h1>
      <Suspense fallback={<div className="h-96 animate-pulse rounded-md bg-cream" />}>
        <CategoryList params={params} />
      </Suspense>
    </Container>
  );
}

async function CategoryList({ params }: { params: Promise<{ toko: string }> }) {
  const branch = await branchFrom(params);
  const categories = await getCategories(branch.tenant);
  return (
    <ul className="divide-y divide-line border-y border-line">
      <li>
        <Link
          href={`/${branch.code}/produk`}
          className="flex items-center justify-between py-4 font-medium hover:text-accent"
        >
          Semua produk
          <ChevronRight className="size-4 text-muted" />
        </Link>
      </li>
      {categories.map((c) => (
        <li key={c.id}>
          <Link
            href={`/${branch.code}/kategori/${c.slug}`}
            className="flex items-center justify-between py-4 hover:text-accent"
          >
            <span>{displayName(c.name)}</span>
            <span className="flex items-center gap-2 text-sm text-muted tabular-nums">
              {c.count}
              <ChevronRight className="size-4" />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
