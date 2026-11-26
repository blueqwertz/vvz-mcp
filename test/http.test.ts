import { describe, expect, it, vi } from "vitest";
import { Http, UpstreamError } from "../src/http.js";

const res = (body: string, status = 200) => new Response(body, { status });

describe("Http", () => {
  it("builds stable URLs and skips empty params", () => {
    const h = new Http();
    expect(h.url({ S: "26W", C: "L", I: "0120", X: undefined, Y: "" })).toBe(
      "https://vvz.wu.ac.at/cgi-bin/vvz.pl?C=L&I=0120&S=26W",
    );
  });
  it("caches and de-duplicates concurrent identical requests", async () => {
    const f = vi.fn(async () => res("ok"));
    const h = new Http({ fetch: f, minIntervalMs: 0 });
    const [a, b] = await Promise.all([h.get({ C: "L" }), h.get({ C: "L" })]);
    await h.get({ C: "L" });
    expect([a, b]).toEqual(["ok", "ok"]);
    expect(f).toHaveBeenCalledTimes(1);
  });
  it("expires cache entries", async () => {
    const f = vi.fn(async () => res("ok"));
    const h = new Http({ fetch: f, minIntervalMs: 0, ttlMs: 0 });
    await h.get({ C: "L" });
    await h.get({ C: "L" });
    expect(f).toHaveBeenCalledTimes(2);
  });
  it("retries transient 5xx and then succeeds", async () => {
    const f = vi.fn().mockResolvedValueOnce(res("", 503)).mockResolvedValueOnce(res("fine"));
    const h = new Http({ fetch: f, minIntervalMs: 0 });
    expect(await h.get({ C: "L" })).toBe("fine");
    expect(f).toHaveBeenCalledTimes(2);
  });
  it("does not retry 4xx", async () => {
    const f = vi.fn(async () => res("", 404));
    const h = new Http({ fetch: f, minIntervalMs: 0 });
    await expect(h.get({ C: "L" })).rejects.toMatchObject({ status: 404 });
    expect(f).toHaveBeenCalledTimes(1);
  });
  it("gives up after the retry budget with a clear error", async () => {
    const f = vi.fn(async () => {
      throw new Error("ECONNRESET");
    });
    const h = new Http({ fetch: f, minIntervalMs: 0, retries: 1 });
    await expect(h.get({ C: "L" })).rejects.toBeInstanceOf(UpstreamError);
    expect(f).toHaveBeenCalledTimes(2);
  });
  it("spaces requests by the minimum interval", async () => {
    const times: number[] = [];
    const f = vi.fn(async () => {
      times.push(Date.now());
      return res("x");
    });
    const h = new Http({ fetch: f, minIntervalMs: 80 });
    await Promise.all([h.get({ C: "A" }), h.get({ C: "B" })]);
    expect(times[1]! - times[0]!).toBeGreaterThanOrEqual(70);
  });
});
