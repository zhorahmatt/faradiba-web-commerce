import { beforeEach, describe, expect, it } from "vitest";

import { FRESH_MS, refreshStockIfStale, resetLiveStockState, takeSlot } from "./live-stock";

describe("live stock guard", () => {
  beforeEach(() => resetLiveStockState());

  it("skips the API when stock was checked less than a minute ago", async () => {
    const now = Date.now();
    const result = await refreshStockIfStale(
      "faradiba",
      { kodeoneId: "x", stockCheckedAt: new Date(now - FRESH_MS + 1_000) },
      now,
    );
    expect(result).toBe("fresh");
  });

  it("allows a limited number of live checks per branch per minute", () => {
    const now = 1_000_000;
    for (let i = 0; i < 3; i++) expect(takeSlot("faradiba", now + i, 3)).toBe(true);
    expect(takeSlot("faradiba", now + 10, 3)).toBe(false);
    expect(takeSlot("faradiba-adhiyaksa", now + 10, 3)).toBe(true);
    expect(takeSlot("faradiba", now + 60_001, 3)).toBe(true);
  });
});
