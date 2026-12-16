import type { Metadata } from "next";
import { Suspense } from "react";

import { ProductGridSkeleton } from "@/components/product-card";
import { ProductListing } from "@/components/product-listing";
import { Container } from "@/components/section";
import { branchFrom } from "@/lib/storefront/branch-params";

export async function generateMetadata({ params }: PageProps<"/[toko]/produk">): Promise<Metadata> {
  const branch = await branchFrom(params);
  return {
    title: `Semua produk ${branch.name}`,
    alternates: { canonical: `/${branch.code}/produk` },
  };
}

export default function AllProducts({ params, searchParams }: PageProps<"/[toko]/produk">) {
  return (
    <Container className="pt-8">
      <h1 className="mb-6 font-serif text-3xl font-normal tracking-tight">Semua produk</h1>
      <Suspense fallback={<ProductGridSkeleton />}>
        <Listing params={params} searchParams={searchParams} />
      </Suspense>
    </Container>
  );
}

async function Listing({
  params,
  searchParams,
}: Pick<PageProps<"/[toko]/produk">, "params" | "searchParams">) {
  const [branch, search] = await Promise.all([branchFrom(params), searchParams]);
  return <ProductListing branch={branch} search={search} />;
}
