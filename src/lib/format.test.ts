import { describe, expect, it } from "vitest";

import { displayName, effectivePrice, excerpt, formatRupiah } from "./format";

describe("formatRupiah", () => {
  it("writes rupiah without decimals and with dot separators", () => {
    expect(formatRupiah(165000)).toBe("Rp 165.000");
    expect(formatRupiah(0)).toBe("Rp 0");
    expect(formatRupiah(1250000)).toBe("Rp 1.250.000");
  });
});

describe("effectivePrice", () => {
  it("uses the online price when the store set one", () => {
    expect(effectivePrice({ price: 100000, onlinePrice: 90000 })).toBe(90000);
    expect(effectivePrice({ price: 100000, onlinePrice: null })).toBe(100000);
  });
});

describe("displayName", () => {
  it("turns till capitals into title case", () => {
    expect(displayName("MUKENA NAGITA")).toBe("Mukena Nagita");
    expect(displayName("  GAMIS   SYARI ")).toBe("Gamis Syari");
  });
  it("keeps SKU-like tokens and size codes", () => {
    expect(displayName("MUKENA FIONA M68")).toBe("Mukena Fiona M68");
    expect(displayName("GAMIS JUMBO XXL")).toBe("Gamis Jumbo XXL");
  });
  it("capitalises after hyphens and slashes", () => {
    expect(displayName("ABU-ABU/HITAM")).toBe("Abu-Abu/Hitam");
  });
});

describe("excerpt", () => {
  it("returns short text unchanged and cuts long text at a word", () => {
    expect(excerpt("Mukena  adem\nnyaman")).toBe("Mukena adem nyaman");
    const long = "kata ".repeat(60);
    const out = excerpt(long, 100);
    expect(out.length).toBeLessThanOrEqual(100);
    expect(out.endsWith("…")).toBe(true);
  });
});
