// HC-33 slice 7: what an answer (or no answer) means. Offline is not signed out: only a real "not signed in" shows the login screen.
import { afterEach, describe, expect, it, vi } from "vitest";
import { api, classify, forgetSession, Offline, Unauthorized, Unavailable } from "./api";

afterEach(() => vi.unstubAllGlobals());
const reply = (o: Record<string, unknown>) => vi.stubGlobal("fetch", async () => ({ ok: true, status: 200, json: async () => ({ v: 1 }), ...o }));

describe("classify", () => {
  it("401 and an Access redirect (opaque redirect, or an HTML login page) are 'not signed in'", () => {
    expect(classify({ ok: false, status: 401 })).toBe("unauthorized");
    expect(classify({ ok: false, status: 0, type: "opaqueredirect" })).toBe("unauthorized");
    expect(classify({ ok: true, status: 200, headers: { get: () => "text/html; charset=utf-8" } })).toBe("unauthorized");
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
