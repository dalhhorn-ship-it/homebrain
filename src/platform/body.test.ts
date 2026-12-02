import { describe, expect, it } from "vitest";
import { Hono } from "hono";
import { BodyTooLarge, readJsonCapped } from "./body";

function app(max: number) {
  const a = new Hono();
  a.post("/", async (c) => {
    try { return c.json({ body: await readJsonCapped(c, max) }); } catch (e) { return c.text(e instanceof BodyTooLarge ? "413" : "500", e instanceof BodyTooLarge ? 413 : 500); }
  });
  return a;
}
function chunked(parts: string[]) {
  const enc = new TextEncoder();
  let pulled = 0;
  const stream = new ReadableStream<Uint8Array>({ pull(ctl) { pulled++; if (parts.length) ctl.enqueue(enc.encode(parts.shift()!)); else ctl.close(); } });
  return { stream, pulled: () => pulled };
}

describe("readJsonCapped (TD-016)", () => {
  it("parses a small body", async () => {
    const res = await app(100).request("/", { method: "POST", body: '{"a":1}' });
    expect(await res.json()).toEqual({ body: { a: 1 } });
  });
  it("refuses a chunked body without Content-Length once it passes the cap, without reading the rest", async () => {
    const { stream, pulled } = chunked(Array.from({ length: 50 }, () => "x".repeat(40)));
    const res = await app(100).fetch(new Request("http://x/", { method: "POST", body: stream, duplex: "half" } as RequestInit));
    expect(res.status).toBe(413);
    expect(pulled()).toBeLessThan(10);
  });
  it("returns null for malformed JSON", async () => {
    const res = await app(100).request("/", { method: "POST", body: "{nope" });
    expect(await res.json()).toEqual({ body: null });
  });
});

describe("readJsonStreamed (delivery/automation/wall bodies, security audit 2026-12-02)", () => {
  it("refuses an oversize chunked body without buffering all of it", async () => {
    const { readJsonStreamed } = await import("./body");
    let pulled = 0;
    const stream = new ReadableStream<Uint8Array>({ pull(ctl) { pulled++; if (pulled < 1000) ctl.enqueue(new TextEncoder().encode("x".repeat(64))); else ctl.close(); } });
    await expect(readJsonStreamed(new Request("http://x/", { method: "POST", body: stream, duplex: "half" } as RequestInit), 200)).rejects.toBeInstanceOf(BodyTooLarge);
    expect(pulled).toBeLessThan(10);
  });
});
