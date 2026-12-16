/**
 * Local copy of the KodeOne catalog, one row set per Faradiba branch (store).
 * `kodeone_id` is the id from the Catalog API; it is only unique within one store,
 * so products are never merged across stores by SKU (the same SKU exists in both
 * branches with different ids).
 */
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

export const stores = pgTable("stores", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** KodeOne tenant slug: `faradiba` (Pusat) or `faradiba-adhiyaksa`. */
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  /** Filled from GET /me on first sync; guards against a key opening the wrong store. */
  kodeoneTenantId: uuid("kodeone_tenant_id").unique(),
  /** Name of the env var holding this store's API key. The key itself never touches the DB. */
  apiKeyEnv: text("api_key_env").notNull(),
  whatsappNumber: text("whatsapp_number"),
  isActive: boolean("is_active").notNull().default(true),
  ...timestamps,
});

export const categories = pgTable(
  "categories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    storeId: uuid("store_id")
      .notNull()
      .references(() => stores.id, { onDelete: "cascade" }),
    kodeoneId: uuid("kodeone_id").notNull(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    isActive: boolean("is_active").notNull().default(true),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    unique("categories_store_kodeone_uq").on(t.storeId, t.kodeoneId),
    unique("categories_store_slug_uq").on(t.storeId, t.slug),
  ],
);

export const products = pgTable(
  "products",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    storeId: uuid("store_id")
      .notNull()
      .references(() => stores.id, { onDelete: "cascade" }),
    kodeoneId: uuid("kodeone_id").notNull(),
    categoryId: uuid("category_id").references(() => categories.id, { onDelete: "set null" }),
    sku: text("sku").notNull().default(""),
    barcode: text("barcode").notNull().default(""),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    description: text("description").notNull().default(""),
    /** Rupiah, no decimals. */
    price: integer("price").notNull(),
    onlinePrice: integer("online_price"),
    /** Cheapest variant price. Taken from the product detail: the list can return null. */
    priceFrom: integer("price_from"),
    /** Normalised to lower case ("pcs"); the API mixes PCS/pcs. */
    unit: text("unit").notNull().default("pcs"),
    weightGrams: integer("weight_grams"),
    minOrderQty: integer("min_order_qty").notNull().default(1),
    stockQty: integer("stock_qty").notNull().default(0),
    inStock: boolean("in_stock").notNull().default(false),
    availableOnline: boolean("available_online").notNull().default(true),
    hasVariants: boolean("has_variants").notNull().default(false),
    variantCount: integer("variant_count").notNull().default(0),
    /** Main photo; "" when the store has none. Taken from the detail endpoint. */
    imageUrl: text("image_url").notNull().default(""),
    kodeoneCreatedAt: timestamp("kodeone_created_at", { withTimezone: true }).notNull(),
    kodeoneUpdatedAt: timestamp("kodeone_updated_at", { withTimezone: true }).notNull(),
    /** False once the product disappears from the list or answers 404. */
    isActive: boolean("is_active").notNull().default(true),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
    detailSyncedAt: timestamp("detail_synced_at", { withTimezone: true }),
    stockCheckedAt: timestamp("stock_checked_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    unique("products_store_kodeone_uq").on(t.storeId, t.kodeoneId),
    unique("products_store_slug_uq").on(t.storeId, t.slug),
    index("products_listing_idx").on(t.storeId, t.isActive, t.kodeoneCreatedAt.desc()),
    index("products_category_idx").on(t.categoryId),
    index("products_store_sku_idx").on(t.storeId, t.sku),
  ],
);

export type VariantValue = { type: string; value: string };

export const variants = pgTable(
  "variants",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    kodeoneId: uuid("kodeone_id").notNull(),
    /** Colour name, e.g. "ABU SILVER". Faradiba variants are colours only. */
    name: text("name").notNull(),
    sku: text("sku").notNull().default(""),
    barcode: text("barcode").notNull().default(""),
    price: integer("price").notNull(),
    onlinePrice: integer("online_price"),
    stockQty: integer("stock_qty").notNull().default(0),
    inStock: boolean("in_stock").notNull().default(false),
    weightGrams: integer("weight_grams"),
    values: jsonb("values").$type<VariantValue[]>().notNull().default([]),
    position: integer("position").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    ...timestamps,
  },
  (t) => [unique("variants_product_kodeone_uq").on(t.productId, t.kodeoneId)],
);

export const images = pgTable(
  "images",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    variantId: uuid("variant_id").references(() => variants.id, { onDelete: "cascade" }),
    kodeoneId: uuid("kodeone_id").notNull(),
    url: text("url").notNull(),
    isPrimary: boolean("is_primary").notNull().default(false),
    position: integer("position").notNull().default(0),
    ...timestamps,
  },
  (t) => [
    unique("images_product_kodeone_uq").on(t.productId, t.kodeoneId),
    index("images_variant_idx").on(t.variantId),
  ],
);

export const syncRuns = pgTable(
  "sync_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    storeId: uuid("store_id")
      .notNull()
      .references(() => stores.id, { onDelete: "cascade" }),
    /** "catalog" = full list + changed details; "stock" = live stock check. */
    kind: text("kind", { enum: ["catalog", "stock"] }).notNull(),
    status: text("status", { enum: ["running", "success", "failed"] })
      .notNull()
      .default("running"),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    pages: integer("pages").notNull().default(0),
    productsSeen: integer("products_seen").notNull().default(0),
    productsUpserted: integer("products_upserted").notNull().default(0),
    productsDeactivated: integer("products_deactivated").notNull().default(0),
    detailsFetched: integer("details_fetched").notNull().default(0),
    requests: integer("requests").notNull().default(0),
    rateLimited: integer("rate_limited").notNull().default(0),
    /** Last HTTP status that stopped the run (e.g. 401), if any. */
    errorStatus: integer("error_status"),
    error: text("error"),
  },
  (t) => [index("sync_runs_store_started_idx").on(t.storeId, t.startedAt.desc())],
);

/**
 * Summary of each order sent through WhatsApp, for reporting. Customer name, phone and
 * address are not stored: they travel only in the WhatsApp message to the branch.
 */
export const orders = pgTable(
  "orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    storeId: uuid("store_id")
      .notNull()
      .references(() => stores.id, { onDelete: "cascade" }),
    /** Short code in the WhatsApp message so the branch can match it, e.g. FD-1216-7K3Q. */
    code: text("code").notNull().unique(),
    fulfilment: text("fulfilment", { enum: ["antar", "ambil"] }).notNull(),
    itemCount: integer("item_count").notNull(),
    /** Rupiah, before shipping (shipping is agreed with the branch on WhatsApp). */
    subtotal: integer("subtotal").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("orders_store_created_idx").on(t.storeId, t.createdAt.desc())],
);

export const orderItems = pgTable(
  "order_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    productId: uuid("product_id").references(() => products.id, { onDelete: "set null" }),
    variantId: uuid("variant_id").references(() => variants.id, { onDelete: "set null" }),
    /** Copied at order time so the report survives catalog changes. */
    sku: text("sku").notNull().default(""),
    name: text("name").notNull(),
    variantName: text("variant_name"),
    unitPrice: integer("unit_price").notNull(),
    qty: integer("qty").notNull(),
  },
  (t) => [index("order_items_order_idx").on(t.orderId)],
);
