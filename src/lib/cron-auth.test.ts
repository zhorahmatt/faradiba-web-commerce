import { afterEach, describe, expect, it, vi } from "vitest";

const secret = "s".repeat(32);

async function load(env: Record<string, string | undefined>) {
  vi.resetModules();
  vi.stubEnv("DATABASE_URL", "postgres://localhost:5432/x");
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v as string);
  return (await import("./cron-auth")).rejectUnlessCron;
}

const req = (auth?: string) =>
  new Request("http://localhost/api/cron/sync", { headers: auth ? { authorization: auth } : {} });

describe("rejectUnlessCron", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("menerima Bearer CRON_SECRET yang benar", async () => {
    const reject = await load({ CRON_SECRET: secret });
    expect(reject(req(`Bearer ${secret}`))).toBeNull();
  });

  it("menolak tanpa header atau dengan rahasia salah", async () => {
    const reject = await load({ CRON_SECRET: secret });
    expect(reject(req())?.status).toBe(401);
    expect(reject(req(`Bearer ${"x".repeat(32)}`))?.status).toBe(401);
  });

  it("503 bila CRON_SECRET belum diatur", async () => {
    const reject = await load({ CRON_SECRET: "" });
    expect(reject(req(`Bearer ${secret}`))?.status).toBe(503);
  });
});
