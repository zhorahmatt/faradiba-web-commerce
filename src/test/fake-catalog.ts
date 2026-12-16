/** In-memory stand-in for the KodeOne API, shared by the sync and storefront tests. */
import { randomUUID } from "node:crypto";

import type { CatalogSource } from "@/lib/catalog/sync";
import type { KodeOneCategory, KodeOneProduct, KodeOneProductDetail } from "@/lib/kodeone/types";

export class FakeCatalog implements CatalogSource {
  stats = { requests: 0, rateLimited: 0, retries: 0 };
  tenantId = randomUUID();
  slug = "faradiba";
  categoryList: KodeOneCategory[] = [];
  list: KodeOneProduct[] = [];
  details = new Map<string, KodeOneProductDetail>();
  detailCalls: string[] = [];
  meError?: Error;
  productError?: Error;

  add(detail: KodeOneProductDetail, listOverrides: Partial<KodeOneProduct> = {}) {
    const base: Partial<KodeOneProductDetail> = { ...detail };
    delete base.images;
    delete base.variants;
    delete base.variant_types;
    this.list.push({ ...(base as KodeOneProduct), ...listOverrides });
    this.details.set(detail.id, detail);
  }
  async me() {
    this.stats.requests++;
    if (this.meError) throw this.meError;
    return {
      tenant: { id: this.tenantId, slug: this.slug, name: "Faradiba-Pusat" },
      key: { name: "test", scopes: ["catalog:read"], rate_limit_rpm: 120 },
    };
  }
  async categories() {
    this.stats.requests++;
    return this.categoryList;
  }
  async allProducts() {
    this.stats.requests++;
    return { items: this.list, pages: 1, total: this.list.length };
  }
  async product(id: string) {
    this.stats.requests++;
    this.detailCalls.push(id);
    if (this.productError) throw this.productError;
    return this.details.get(id) ?? null;
  }
}
