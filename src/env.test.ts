import { describe, expect, it } from "vitest";

import { getEnv } from "./env";

const base = { DATABASE_URL: "postgres://localhost:5432/x" };

describe("getEnv", () => {
  it("KODEONE_BASE_URL harus URL bila diisi", () => {
    expect(getEnv({ ...base, KODEONE_BASE_URL: "https://example.test/api" }).KODEONE_BASE_URL).toBe(
      "https://example.test/api",
    );
    expect(() => getEnv({ ...base, KODEONE_BASE_URL: "bukan url" })).toThrow(/KODEONE_BASE_URL/);
  });

  it("kunci KodeOne opsional, tapi bila diisi harus berbentuk ko_live_…", () => {
    expect(getEnv({ ...base, KODEONE_KEY_PUSAT: "ko_live_abc123" }).KODEONE_KEY_PUSAT).toBe(
      "ko_live_abc123",
    );
    expect(() => getEnv({ ...base, KODEONE_KEY_PUSAT: "rahasia" })).toThrow(/KODEONE_KEY_PUSAT/);
  });

  it("nilai kosong dianggap belum diisi (seperti di .env.example)", () => {
    const env = getEnv({ ...base, KODEONE_KEY_PUSAT: "", CRON_SECRET: "", ALERT_WEBHOOK_URL: "" });
    expect(env.KODEONE_KEY_PUSAT).toBeUndefined();
    expect(env.CRON_SECRET).toBeUndefined();
    expect(env.SYNC_RPM).toBe(60);
  });

  it("menolak env tanpa DATABASE_URL", () => {
    expect(() => getEnv({})).toThrow(/DATABASE_URL/);
  });
});
