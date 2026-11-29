import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import worker, { CONSENT, MSG } from "../src/worker.js";

const mkKv = () => {
  const m = new Map();
  return { m, get: async (k) => (m.has(k) ? m.get(k) : null), put: async (k, v) => void m.set(k, v) };
};
const mkEnv = (kv = mkKv()) => ({
  WAITLIST: kv,
  ASSETS: { fetch: async () => new Response("asset", { status: 200 }) },
});
const json = (body) =>
  new Request("https://x.test/api/waitlist", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
const form = (body) =>
  new Request("https://x.test/api/waitlist", { method: "POST", body: new URLSearchParams(body) });

test("valid email stored once with ts and consent", async () => {
  const env = mkEnv();
  const res = await worker.fetch(json({ email: "  Pa@Voorbeeld.NL " }), env);
  assert.equal(res.status, 200);
  assert.equal((await res.json()).ok, true);
  const rec = JSON.parse(env.WAITLIST.m.get("pa@voorbeeld.nl"));
  assert.equal(rec.email, "Pa@Voorbeeld.NL");
  assert.equal(rec.consent, CONSENT);
  assert.ok(!Number.isNaN(Date.parse(rec.ts)));
});

test("duplicate does not overwrite", async () => {
  const env = mkEnv();
  await worker.fetch(json({ email: "a@b.nl" }), env);
  const first = env.WAITLIST.m.get("a@b.nl");
  await new Promise((r) => setTimeout(r, 5));
  const res = await worker.fetch(json({ email: "A@B.nl" }), env);
  assert.equal(res.status, 200);
  assert.equal(env.WAITLIST.m.size, 1);
  assert.equal(env.WAITLIST.m.get("a@b.nl"), first);
});

test("invalid or empty email gives 400 and stores nothing", async () => {
  const env = mkEnv();
  for (const email of ["", "   ", "nope", "a@b", undefined]) {
    const res = await worker.fetch(json({ email }), env);
    assert.equal(res.status, 400);
    assert.equal((await res.json()).message, MSG.invalid);
  }
  assert.equal(env.WAITLIST.m.size, 0);
});

test("honeypot answers success and stores nothing", async () => {
  const env = mkEnv();
  const res = await worker.fetch(json({ email: "bot@x.nl", website: "http://spam" }), env);
  assert.equal(res.status, 200);
  assert.equal(env.WAITLIST.m.size, 0);
});

test("no-JS form redirects", async () => {
  const env = mkEnv();
  const ok = await worker.fetch(form({ email: "a@b.nl", website: "" }), env);
  assert.equal(ok.status, 303);
  assert.equal(ok.headers.get("location"), "/bedankt.html");
  const bad = await worker.fetch(form({ email: "x" }), env);
  assert.equal(bad.status, 303);
  assert.equal(bad.headers.get("location"), "/?fout=email");
  assert.equal(env.WAITLIST.m.size, 1);
});

test("missing binding or KV error gives 503", async () => {
  const res = await worker.fetch(json({ email: "a@b.nl" }), { ASSETS: mkEnv().ASSETS });
  assert.equal(res.status, 503);
  assert.equal((await res.json()).message, MSG.error);
  const broken = mkEnv({ get: async () => { throw new Error("kv"); }, put: async () => {} });
  assert.equal((await worker.fetch(json({ email: "a@b.nl" }), broken)).status, 503);
});

test("other requests pass through to ASSETS", async () => {
  const res = await worker.fetch(new Request("https://x.test/"), mkEnv());
  assert.equal(await res.text(), "asset");
});

test("consent text on the page matches what is stored", () => {
  const html = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
  assert.ok(html.includes(CONSENT));
});
