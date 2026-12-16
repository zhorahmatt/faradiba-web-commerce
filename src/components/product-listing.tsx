import type { Branch } from "@/lib/branches";
import { firstParam } from "@/lib/storefront/branch-params";
import { getCategories, getProducts } from "@/lib/storefront/data";
import { SORTS, type SortKey } from "@/lib/storefront/queries";

import { CategoryChips } from "./category-chips";
import { ListingControls, Pagination, type ListingState } from "./listing-controls";
import { ProductGrid } from "./product-card";

type Search = Record<string, string | string[] | undefined>;

export function listingState(search: Search): ListingState {
  const sort = firstParam(search.urut);
  const page = Number.parseInt(firstParam(search.hal) ?? "1", 10);
  return {
    sort: SORTS.includes(sort as SortKey) ? (sort as SortKey) : "terbaru",
    inStockOnly: firstParam(search.tersedia) === "1",
    page: Number.isFinite(page) && page > 0 ? page : 1,
  };
}

/** Grid with category chips, filter/sort and paging; shared by "all products" and categories. */
export async function ProductListing({
  branch,
  search,
  category,
}: {
  branch: Branch;
  search: Search;
  category?: { id: string; slug: string };
}) {
  const state = listingState(search);
  const basePath = category
    ? `/${branch.code}/kategori/${category.slug}`
    : `/${branch.code}/produk`;
  const [result, categories] = await Promise.all([
    getProducts(branch.tenant, {
      categoryId: category?.id,
      inStockOnly: state.inStockOnly,
      sort: state.sort,
      page: state.page,
    }),
    getCategories(branch.tenant),
  ]);
  const current = { ...state, page: result.page };

  return (
    <>
      <div className="space-y-5">
        <CategoryChips
          categories={categories.slice(0, 12)}
          branch={branch.code}
          active={category?.slug}
        />
        <ListingControls basePath={basePath} state={current} total={result.total} />
      </div>
      <div className="mt-6">
        {result.items.length > 0 ? (
          <ProductGrid products={result.items} branch={branch.code} />
        ) : (
          <p className="rounded-md bg-cream px-5 py-10 text-center text-ink-soft">
            {state.inStockOnly
              ? "Belum ada produk yang tersedia di sini. Coba lihat semua produk."
              : "Belum ada produk di sini."}
          </p>
        )}
      </div>
      <Pagination basePath={basePath} state={current} pageCount={result.pageCount} />
    </>
  );
}
