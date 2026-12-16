import { describe, expect, it } from "vitest";

import { KodeOneAuthError, KodeOneClient, KodeOneError } from "./client";
import { productFixture } from "./fixtures";

type Reply = { status: number; body?: unknown; headers?: Record<string, string> } | Error;

function setup(replies: Reply[], opts: { rpm?: number } = {}) {
  const calls: { url: string; headers: Headers }[] = [];
  const sleeps: number[] = [];
  let clock = 0;
  const fetchImpl = (async (url: string, init?: RequestInit) => {
    calls.push({ url, headers: new Headers(init?.headers) });
    const reply = replies.shift();
    if (!reply) throw new Error("tidak ada balasan tersisa");
    if (reply instanceof Error) throw reply;
    return new Response(JSON.stringify(reply.body ?? {}), {
      status: reply.status,
      headers: reply.headers,
    });
  }) as unknown as typeof fetch;
  const client = new KodeOneClient({
    baseUrl: "https://kodeone.test/catalog/",
    apiKey: "ko_test_abc",
    rpm: opts.rpm ?? 6000,
    fetch: fetchImpl,
    now: () => clock,
    sleep: async (ms) => {
      sleeps.push(ms);
      clock += ms;
    },
  });
  return { client, calls, sleeps };
}

const ok = (data: unknown) => ({ status: 200, body: { success: true, data } });
const page = (n: number, totalPages: number, items = [productFixture()]) =>
  ok({
    items,
    pagination: { page: n, limit: 200, total: items.length * totalPages, total_pages: totalPages },
  });

describe("KodeOneClient", () => {
  it("mengirim kunci di header X-API-Key, bukan di URL", async () => {
    const { client, calls } = setup([ok([{ id: "c1", name: "MUKENA" }])]);
    await client.categories();
    expect(calls[0].url).toBe("https://kodeone.test/catalog/categories");
    expect(calls[0].headers.get("X-API-Key")).toBe("ko_test_abc");
  });

  it("mengikuti total_pages sampai halaman terakhir", async () => {
    const { client, calls } = setup([page(1, 3), page(2, 3), page(3, 3)]);
    const res = await client.allProducts();
    expect(res.items).toHaveLength(3);
    expect(res.pages).toBe(3);
    expect(calls.map((c) => new URL(c.url).searchParams.get("page"))).toEqual(["1", "2", "3"]);
  });

  it("429: menunggu Retry-After lalu mengulang", async () => {
    const { client, sleeps } = setup([
      { status: 429, headers: { "Retry-After": "17" }, body: { success: false, message: "Kuota" } },
      ok([]),
    ]);
    await expect(client.categories()).resolves.toEqual([]);
    expect(sleeps).toContain(17_000);
    expect(client.stats.rateLimited).toBe(1);
  });

  it("5xx: mengulang dengan jeda 5, 15, 60 detik lalu menyerah", async () => {
    const err = { status: 500, body: { success: false, message: "Gangguan" } };
    const { client, sleeps } = setup([err, err, err, err]);
    await expect(client.categories()).rejects.toMatchObject({ status: 500 });
    expect(sleeps.filter((s) => s >= 5_000)).toEqual([5_000, 15_000, 60_000]);
  });

  it("galat jaringan diulang seperti 5xx", async () => {
    const { client } = setup([new TypeError("fetch failed"), ok([])]);
    await expect(client.categories()).resolves.toEqual([]);
    expect(client.stats.retries).toBe(1);
  });

  it("401 melempar KodeOneAuthError tanpa mengulang dan tanpa membocorkan kunci", async () => {
    const { client, calls } = setup([
      { status: 401, body: { success: false, message: "API key tidak valid" } },
    ]);
    const err = await client.me().catch((e: unknown) => e);
    expect(err).toBeInstanceOf(KodeOneAuthError);
    expect(String((err as Error).message)).not.toContain("ko_test_abc");
    expect(calls).toHaveLength(1);
  });

  it("404 pada detail produk menghasilkan null", async () => {
    const { client } = setup([
      { status: 404, body: { success: false, message: "Produk tidak ditemukan" } },
    ]);
    await expect(client.product("x")).resolves.toBeNull();
  });

  it("400 tidak diulang", async () => {
    const { client, calls } = setup([
      { status: 400, body: { success: false, message: "page tidak valid" } },
    ]);
    await expect(client.productsPage(-1)).rejects.toBeInstanceOf(KodeOneError);
    expect(calls).toHaveLength(1);
  });

  it("menolak respons yang tidak sesuai kontrak", async () => {
    const { client } = setup([ok({ items: [{ id: 1 }], pagination: {} })]);
    await expect(client.productsPage(1)).rejects.toThrow(/tidak sesuai kontrak/);
  });

  it("membatasi laju sesuai rpm", async () => {
    const { client, sleeps } = setup([ok([]), ok([]), ok([])], { rpm: 60 });
    await client.categories();
    await client.categories();
    await client.categories();
    expect(sleeps).toEqual([1_000, 1_000]);
  });
});
