import type { Metadata } from "next";
import { Suspense } from "react";

import { CategoryChips } from "@/components/category-chips";
import { SearchIcon } from "@/components/icons";
import { ProductGrid, ProductGridSkeleton } from "@/components/product-card";
import { Container } from "@/components/section";
import { branchFrom, firstParam } from "@/lib/storefront/branch-params";
import { getCategories, search } from "@/lib/storefront/data";
import { SEARCH_MAX_LENGTH, SEARCH_MIN_LENGTH } from "@/lib/storefront/queries";

type Props = PageProps<"/[toko]/cari">;

export const metadata: Metadata = {
  title: "Cari produk",
  robots: { index: false, follow: true },
};

export default function SearchPage({ params, searchParams }: Props) {
  return (
    <Container width="max-w-4xl" className="pt-6">
      <h1 className="sr-only">Cari produk</h1>
      <Suspense fallback={<SearchForm action="" query="" />}>
        <SearchBody params={params} searchParams={searchParams} />
      </Suspense>
    </Container>
  );
}

function SearchForm({ action, query }: { action: string; query: string }) {
  return (
    <form action={action} role="search" className="relative">
      <label htmlFor="q" className="sr-only">
        Cari nama produk, kode, atau warna
      </label>
      <SearchIcon className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted" />
      <input
        id="q"
        name="q"
        type="search"
        defaultValue={query}
        maxLength={SEARCH_MAX_LENGTH}
        autoFocus={!query}
        enterKeyHint="search"
        autoComplete="off"
        placeholder="Mukena, gamis, kode, atau warna"
        className="h-12 w-full rounded-full border border-line bg-paper pr-4 pl-12 text-base placeholder:text-muted focus:border-ink/40 focus:outline-none"
      />
    </form>
  );
}

async function SearchBody({ params, searchParams }: Pick<Props, "params" | "searchParams">) {
  const [branch, sp] = await Promise.all([branchFrom(params), searchParams]);
  const query = (firstParam(sp.q) ?? "").trim().slice(0, SEARCH_MAX_LENGTH);
  const action = `/${branch.code}/cari`;

  return (
    <>
      <SearchForm key={query} action={action} query={query} />
      <div className="mt-8">
        {query.length >= SEARCH_MIN_LENGTH ? (
          <Suspense fallback={<ProductGridSkeleton />}>
            <Results tenant={branch.tenant} branch={branch.code} query={query} />
          </Suspense>
        ) : (
          <Suggestions tenant={branch.tenant} branch={branch.code} />
        )}
      </div>
    </>
  );
}

async function Results({
  tenant,
  branch,
  query,
}: {
  tenant: string;
  branch: string;
  query: string;
}) {
  const products = await search(tenant, query);
  if (products.length === 0) {
    return (
      <div className="space-y-6">
        <p className="text-ink-soft">
          Tidak ada produk untuk “{query}”. Coba kata lain atau lihat kategori di bawah.
        </p>
        <Suggestions tenant={tenant} branch={branch} />
      </div>
    );
  }
  return (
    <>
      <p className="mb-5 text-sm text-muted" aria-live="polite">
        {products.length} produk untuk “{query}”
      </p>
      <ProductGrid products={products} branch={branch} />
    </>
  );
}

async function Suggestions({ tenant, branch }: { tenant: string; branch: string }) {
  const categories = await getCategories(tenant);
  return (
    <section>
      <h2 className="mb-3 text-xs tracking-wide text-muted uppercase">Kategori populer</h2>
      <CategoryChips categories={categories.slice(0, 8)} branch={branch} showAll={false} />
    </section>
  );
}
