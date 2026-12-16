/**
 * Server-side environment. Never import this from a client component:
 * the KodeOne keys must not reach the browser bundle.
 */
import { z } from "zod";

const kodeoneKey = z
  .string()
  .regex(/^ko_(live|test)_[A-Za-z0-9]+$/, "harus berbentuk ko_live_… atau ko_test_…");

export const envSchema = z.object({
  DATABASE_URL: z.string().min(1),
  /** From the KodeOne integration guide (shared privately). Required once the catalog sync runs. */
  KODEONE_BASE_URL: z.url().optional(),
  /** Optional until the catalog sync (Fase 2) runs. */
  KODEONE_KEY_PUSAT: kodeoneKey.optional(),
  KODEONE_KEY_ADHIYAKSA: kodeoneKey.optional(),
  /** Shared secret the cron sends to the sync endpoint. */
  CRON_SECRET: z.string().min(16).optional(),
});

export type Env = z.infer<typeof envSchema>;

let cached: Env | undefined;

/** Parsed lazily so `next build` does not need runtime secrets. */
export function getEnv(source: Record<string, string | undefined> = process.env): Env {
  if (source === process.env && cached) return cached;
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
    throw new Error(`Env tidak valid:\n- ${issues.join("\n- ")}`);
  }
  if (source === process.env) cached = parsed.data;
  return parsed.data;
}
