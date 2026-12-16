/**
 * Response shapes of the KodeOne Catalog API (integration guide, 11 Oct 2026).
 * Parsed with zod so a contract change fails loudly in the sync instead of
 * writing bad rows. Unknown extra fields are dropped: the guide says fields may be added.
 */
import { z } from "zod";

const money = z.number().int();
const isoDate = z.string().min(1);

export const meSchema = z.object({
  tenant: z.object({ id: z.string(), slug: z.string(), name: z.string() }),
  key: z.object({
    name: z.string(),
    scopes: z.array(z.string()),
    rate_limit_rpm: z.number().int(),
  }),
});

export const categorySchema = z.object({ id: z.string(), name: z.string() });

export const productSchema = z.object({
  id: z.string(),
  sku: z.string(),
  barcode: z.string(),
  name: z.string(),
  description: z.string(),
  category: categorySchema.nullable(),
  price: money,
  online_price: money.nullable(),
  price_from: money.nullable(),
  unit: z.string(),
  weight_grams: z.number().int().nullable(),
  min_order_qty: z.number().int().nullable(),
  stock_qty: z.number().int(),
  in_stock: z.boolean(),
  available_online: z.boolean(),
  has_variants: z.boolean(),
  variant_count: z.number().int(),
  image_url: z.string(),
  created_at: isoDate,
  updated_at: isoDate,
});

export const imageSchema = z.object({
  id: z.string(),
  url: z.string(),
  is_primary: z.boolean(),
  order: z.number().int(),
  variant_id: z.string().nullable(),
});

export const variantSchema = z.object({
  id: z.string(),
  name: z.string(),
  sku: z.string(),
  barcode: z.string(),
  price: money,
  online_price: money.nullable(),
  stock_qty: z.number().int(),
  in_stock: z.boolean(),
  weight_grams: z.number().int().nullable(),
  values: z.array(z.object({ type: z.string(), value: z.string() })),
  images: z.array(imageSchema),
});

export const productDetailSchema = productSchema.extend({
  images: z.array(imageSchema),
  variant_types: z.array(
    z.object({ id: z.string(), name: z.string(), values: z.array(z.string()) }),
  ),
  variants: z.array(variantSchema),
});

export const paginationSchema = z.object({
  page: z.number().int(),
  limit: z.number().int(),
  total: z.number().int(),
  total_pages: z.number().int(),
});

export const productPageSchema = z.object({
  items: z.array(productSchema),
  pagination: paginationSchema,
});

export type KodeOneMe = z.infer<typeof meSchema>;
export type KodeOneCategory = z.infer<typeof categorySchema>;
export type KodeOneProduct = z.infer<typeof productSchema>;
export type KodeOneProductDetail = z.infer<typeof productDetailSchema>;
export type KodeOneVariant = z.infer<typeof variantSchema>;
export type KodeOneImage = z.infer<typeof imageSchema>;
export type KodeOneProductPage = z.infer<typeof productPageSchema>;
