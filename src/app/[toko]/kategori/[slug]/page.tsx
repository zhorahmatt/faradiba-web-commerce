import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { ProductGridSkeleton } from "@/components/product-card";
import { ProductListing } from "@/components/product-listing";
import { Container } from "@/components/section";
import { displayName } from "@/lib/format";
import { branchFrom } from "@/lib/storefront/branch-params";
import { getCategory } from "@/lib/storefront/data";

type Props = PageProps<"/[toko]/kategori/[slug]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const branch = await branchFrom(params);
  const { slug } = await params;
  const category = await getCategory(branch.tenant, slug);
  if (!category) return {};
  const name = displayName(category.name);
  return {
    title: `${name} · ${branch.name}`,
    description: `${name} dari ${branch.name}. Harga dan stok mengikuti toko.`,
    alternates: { canonical: `/${branch.code}/kategori/${category.slug}` },
  };
}

export default function CategoryPage({ params, searchParams }: Props) {
  return (
    <Container className="pt-8">
      <Suspense
        fallback={
          <>
            <div className="mb-6 h-9 w-40 rounded bg-cream" />
            <ProductGridSkeleton />
          </>
        }
      >
        <Category params={params} searchParams={searchParams} />
      </Suspense>
    </Container>
  );
}

async function Category({ params, searchParams }: Pick<Props, "params" | "searchParams">) {
  const [branch, { slug }, search] = await Promise.all([branchFrom(params), params, searchParams]);
  const category = await getCategory(branch.tenant, slug);
  if (!category) notFound();
  return (
    <>
      <h1 className="mb-6 font-serif text-3xl font-normal tracking-tight">
        {displayName(category.name)}
      </h1>
      <ProductListing branch={branch} search={search} category={category} />
    </>
  );
}
