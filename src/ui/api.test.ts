// HC-33 slice 7: what an answer (or no answer) means. Offline is not signed out: only a real "not signed in" shows the login screen.
import { afterEach, describe, expect, it, vi } from "vitest";
import { api, classify, forgetSession, Forbidden, newestPerKey, Offline, sequencer, Unauthorized, Unavailable } from "./api";

afterEach(() => vi.unstubAllGlobals());
const reply = (o: Record<string, unknown>) => vi.stubGlobal("fetch", async () => ({ ok: true, status: 200, json: async () => ({ v: 1 }), ...o }));

describe("classify", () => {
  it("401 and an Access redirect (opaque redirect, or an HTML login page) are 'not signed in'", () => {
    expect(classify({ ok: false, status: 401 })).toBe("unauthorized");
    expect(classify({ ok: false, status: 0, type: "opaqueredirect" })).toBe("unauthorized");
    expect(classify({ ok: true, status: 200, headers: { get: () => "text/html; charset=utf-8" } })).toBe("unauthorized");
  });
  it("403 (signed in, not on the allowlist) is its own state: not unavailable, so no 'Geen verbinding' loop", async () => {
    expect(classify({ ok: false, status: 403 })).toBe("forbidden");
    reply({ ok: false, status: 403 });
    await expect(api("/me")).rejects.toBeInstanceOf(Forbidden);
  });
  it("no response is offline; 5xx and 404 are unavailable, never 'not signed in'", () => {
    expect(classify(null)).toBe("offline");
    for (const status of [404, 500, 502, 503]) expect(classify({ ok: false, status })).toBe("unavailable");
    expect(classify({ ok: true, status: 200, headers: { get: () => "application/json" } })).toBe("ok");
  });
});

describe("api()", () => {
  it("maps a rejected fetch to Offline, a 401 to Unauthorized, a 500 to Unavailable", async () => {
    vi.stubGlobal("fetch", async () => { throw new TypeError("Failed to fetch"); });
    await expect(api("/me")).rejects.toBeInstanceOf(Offline);
    reply({ ok: false, status: 401 });
    await expect(api("/me")).rejects.toBeInstanceOf(Unauthorized);
    reply({ ok: false, status: 500 });
    await expect(api("/me")).rejects.toBeInstanceOf(Unavailable);
  });
  it("does not follow redirects (an expired Access session must not look like a network error) and parses JSON", async () => {
    let seen: any;
    vi.stubGlobal("fetch", async (_u: string, init: any) => { seen = init; return { ok: true, status: 200, json: async () => ({ owner: "Dan" }) }; });
    expect(await api<{ owner: string }>("/me")).toEqual({ owner: "Dan" });
    expect(seen.redirect).toBe("manual");
    reply({ json: async () => { throw new SyntaxError("x"); } });
    await expect(api("/me")).rejects.toBeInstanceOf(Unavailable);
  });
  it("forgetSession is callable without state", () => { expect(() => forgetSession()).not.toThrow(); });
});

describe("stale answers (HC-33 review)", () => {
  it("sequencer: stale() is true only for an answer older than the latest applied", () => {
    const s = sequencer(); const a = s.issue(); const b = s.issue();
    expect(s.stale(a)).toBe(false); s.accept(b); expect(s.stale(a)).toBe(true); expect(s.stale(b)).toBe(false);
  });
  it("sequencer: an answer older than one already applied is refused; newer and in-order ones are applied", () => {
    const s = sequencer();
    const a = s.issue(); const b = s.issue(); const c = s.issue();
    expect(s.accept(b)).toBe(true); // the reload after the tick answers first
    expect(s.accept(a)).toBe(false); // the older poll answer must not bring the old tick back
    expect(s.accept(c)).toBe(true);
  });
  it("newestPerKey: the first of two quick taps on one card may not settle the second tap's shown state", () => {
    const t = newestPerKey();
    const first = t.take("c1"); const second = t.take("c1"); const other = t.take("c2");
    expect(t.isNewest("c1", first)).toBe(false);
    expect(t.isNewest("c1", second)).toBe(true);
    expect(t.isNewest("c2", other)).toBe(true);
  });
});
