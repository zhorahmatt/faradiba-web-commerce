/**
 * Server-only client for the KodeOne Catalog API. One instance per store key.
 *
 * Error handling follows the integration guide:
 *  - 429 → wait `Retry-After` seconds, then retry
 *  - 5xx / network error → retry after 5, 15, 60 s, then give up
 *  - 401 / 403 → KodeOneAuthError, never retried (key revoked, expired or missing scope)
 *  - 404 on a product → null (product deactivated by the store)
 *  - 400 → KodeOneError (a bug on our side, retrying will not help)
 */
import type { ZodType } from "zod";

import {
  categorySchema,
  meSchema,
  productDetailSchema,
  productPageSchema,
  type KodeOneCategory,
  type KodeOneMe,
  type KodeOneProduct,
  type KodeOneProductDetail,
  type KodeOneProductPage,
} from "./types";

export class KodeOneError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
    readonly path: string,
  ) {
    super(message);
    this.name = "KodeOneError";
  }
}

/** The key is missing, wrong, revoked, expired (401) or lacks catalog:read (403). */
export class KodeOneAuthError extends KodeOneError {
  constructor(message: string, status: number, path: string) {
    super(message, status, path);
    this.name = "KodeOneAuthError";
  }
}

export type KodeOneClientOptions = {
  baseUrl: string;
  apiKey: string;
  /** Requests per minute this client may use; the key's quota is 120. */
  rpm?: number;
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  /** Delays before each retry on 5xx / network errors. */
  serverRetryDelaysMs?: number[];
  /** Upper bound for a single Retry-After wait. */
  maxRetryAfterMs?: number;
  maxRateLimitRetries?: number;
  timeoutMs?: number;
};

export type KodeOneStats = { requests: number; rateLimited: number; retries: number };

const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export class KodeOneClient {
  readonly stats: KodeOneStats = { requests: 0, rateLimited: 0, retries: 0 };

  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly fetchImpl: typeof fetch;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly now: () => number;
  private readonly minIntervalMs: number;
  private readonly serverRetryDelaysMs: number[];
  private readonly maxRetryAfterMs: number;
  private readonly maxRateLimitRetries: number;
  private readonly timeoutMs: number;
  private nextSlot = 0;

  constructor(opts: KodeOneClientOptions) {
    if (!opts.baseUrl) throw new Error("KODEONE_BASE_URL belum diisi");
    if (!opts.apiKey) throw new Error("Kunci KodeOne belum diisi");
    this.baseUrl = opts.baseUrl.replace(/\/+$/, "");
    this.apiKey = opts.apiKey;
    this.fetchImpl = opts.fetch ?? fetch;
    this.sleep = opts.sleep ?? defaultSleep;
    this.now = opts.now ?? Date.now;
    this.minIntervalMs = Math.ceil(60_000 / (opts.rpm ?? 60));
    this.serverRetryDelaysMs = opts.serverRetryDelaysMs ?? [5_000, 15_000, 60_000];
    this.maxRetryAfterMs = opts.maxRetryAfterMs ?? 65_000;
    this.maxRateLimitRetries = opts.maxRateLimitRetries ?? 5;
    this.timeoutMs = opts.timeoutMs ?? 20_000;
  }

  me(): Promise<KodeOneMe> {
    return this.get("/me", meSchema);
  }

  categories(): Promise<KodeOneCategory[]> {
    return this.get("/categories", categorySchema.array());
  }

  productsPage(page: number, limit = 200): Promise<KodeOneProductPage> {
    return this.get(`/products?limit=${limit}&page=${page}`, productPageSchema);
  }

  /** Every active product, following `total_pages` (the page count changes as the store grows). */
  async allProducts(
    limit = 200,
  ): Promise<{ items: KodeOneProduct[]; pages: number; total: number }> {
    const items: KodeOneProduct[] = [];
    let page = 1;
    let total = 0;
    for (;;) {
      const data = await this.productsPage(page, limit);
      items.push(...data.items);
      total = data.pagination.total;
      if (page >= data.pagination.total_pages || data.items.length === 0) break;
      page += 1;
    }
    return { items, pages: page, total };
  }

  /** Full product with images and variants; null when the store deactivated it (404). */
  async product(id: string): Promise<KodeOneProductDetail | null> {
    try {
      return await this.get(`/products/${encodeURIComponent(id)}`, productDetailSchema);
    } catch (err) {
      if (err instanceof KodeOneError && err.status === 404) return null;
      throw err;
    }
  }

  private async throttle(): Promise<void> {
    const now = this.now();
    const wait = this.nextSlot - now;
    this.nextSlot = Math.max(now, this.nextSlot) + this.minIntervalMs;
    if (wait > 0) await this.sleep(wait);
  }

  private async get<T>(path: string, schema: ZodType<T>): Promise<T> {
    let serverAttempt = 0;
    let rateLimitAttempt = 0;

    for (;;) {
      await this.throttle();
      this.stats.requests += 1;

      let res: Response;
      try {
        res = await this.fetchImpl(this.baseUrl + path, {
          headers: { "X-API-Key": this.apiKey, Accept: "application/json" },
          signal: AbortSignal.timeout(this.timeoutMs),
          cache: "no-store",
        });
      } catch (err) {
        if (serverAttempt < this.serverRetryDelaysMs.length) {
          await this.retryAfterServerError(serverAttempt++);
          continue;
        }
        throw new KodeOneError(`Gagal menghubungi KodeOne: ${String(err)}`, null, path);
      }

      if (res.ok) {
        const body = (await res.json()) as { success?: boolean; data?: unknown };
        const parsed = schema.safeParse(body?.data);
        if (!parsed.success) {
          throw new KodeOneError(
            `Bentuk respons ${path} tidak sesuai kontrak: ${parsed.error.issues
              .slice(0, 3)
              .map((i) => `${i.path.join(".")} ${i.message}`)
              .join("; ")}`,
            res.status,
            path,
          );
        }
        return parsed.data;
      }

      const message = await errorMessage(res);

      if (res.status === 429 && rateLimitAttempt < this.maxRateLimitRetries) {
        rateLimitAttempt += 1;
        this.stats.rateLimited += 1;
        const seconds = Number(res.headers.get("Retry-After"));
        const waitMs = Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : 5_000;
        await this.sleep(Math.min(waitMs, this.maxRetryAfterMs));
        continue;
      }
      if (res.status >= 500 && serverAttempt < this.serverRetryDelaysMs.length) {
        await this.retryAfterServerError(serverAttempt++);
        continue;
      }
      if (res.status === 401 || res.status === 403) {
        throw new KodeOneAuthError(`KodeOne ${res.status}: ${message}`, res.status, path);
      }
      throw new KodeOneError(`KodeOne ${res.status}: ${message}`, res.status, path);
    }
  }

  private async retryAfterServerError(attempt: number): Promise<void> {
    this.stats.retries += 1;
    await this.sleep(this.serverRetryDelaysMs[attempt]);
  }
}

async function errorMessage(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { message?: unknown };
    return typeof body?.message === "string" ? body.message : res.statusText;
  } catch {
    return res.statusText;
  }
}
