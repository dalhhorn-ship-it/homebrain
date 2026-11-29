import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import worker, { CONSENTS, MSG, pickLang } from "../src/worker.js";

const mkKv = () => {
  const m = new Map();
  return { m, get: async (k) => (m.has(k) ? m.get(k) : null), put: async (k, v) => void m.set(k, v), delete: async (k) => void m.delete(k) };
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
  assert.equal(rec.consent, CONSENTS.nl);
  assert.equal(rec.lang, "nl");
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
    assert.equal((await res.json()).message, MSG.nl.invalid);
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
  assert.equal((await res.json()).message, MSG.nl.error);
  const broken = mkEnv({ get: async () => { throw new Error("kv"); }, put: async () => {} });
  assert.equal((await worker.fetch(json({ email: "a@b.nl" }), broken)).status, 503);
});

test("other requests pass through to ASSETS", async () => {
  const res = await worker.fetch(new Request("https://x.test/"), mkEnv());
  assert.equal(await res.text(), "asset");
});

test("consent text on the page matches what is stored", () => {
  const html = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
  assert.ok(html.includes(CONSENTS.nl));
  const en = readFileSync(new URL("../public/en/index.html", import.meta.url), "utf8");
  assert.ok(en.includes(CONSENTS.en));
});

test("pickLang", () => {
  assert.equal(pickLang("nl-NL,nl;q=0.9,en;q=0.8"), "nl");
  assert.equal(pickLang("en-US,en;q=0.9,nl;q=0.8"), "en");
  assert.equal(pickLang("de"), "en");
  assert.equal(pickLang(""), "nl");
  assert.equal(pickLang(null), "nl");
  assert.equal(pickLang("nl;q=0.5,en;q=0.9"), "en");
  assert.equal(pickLang("nl"), "nl");
});

test("/ serves Dutch or redirects to /en/ by Accept-Language", async () => {
  const get = (path, al) => worker.fetch(new Request("https://x.test" + path, al ? { headers: { "accept-language": al } } : {}), mkEnv());
  const nl = await get("/", "nl-BE");
  assert.equal(nl.status, 200);
  assert.equal(nl.headers.get("vary"), "Accept-Language");
  assert.match(nl.headers.get("cache-control"), /no-store/);
  assert.equal((await get("/")).status, 200);
  const en = await get("/index.html", "en-GB");
  assert.equal(en.status, 302);
  assert.equal(en.headers.get("location"), "/en/");
  assert.equal(en.headers.get("vary"), "Accept-Language");
  assert.equal((await get("/en/", "en-GB")).status, 200);
  assert.equal((await get("/privacy.html", "en-GB")).status, 200);
});

test("English messages, redirects and stored consent", async () => {
  const env = mkEnv();
  const bad = await worker.fetch(json({ email: "x", lang: "en" }), env);
  assert.equal(bad.status, 400);
  assert.equal((await bad.json()).message, "Enter an email address, like name@example.com.");
  const r = await worker.fetch(form({ email: "x", lang: "en" }), env);
  assert.equal(r.headers.get("location"), "/en/?error=email");
  const ok = await worker.fetch(form({ email: "E@x.com", lang: "en" }), env);
  assert.equal(ok.headers.get("location"), "/en/thanks.html");
  const rec = JSON.parse(env.WAITLIST.m.get("e@x.com"));
  assert.equal(rec.consent, CONSENTS.en);
  assert.equal(rec.lang, "en");
});

test("removal deletes the address and redirects to the privacy note", async () => {
  const env = mkEnv();
  await worker.fetch(json({ email: "weg@voorbeeld.nl" }), env);
  assert.equal(env.WAITLIST.m.size, 1);
  const res = await worker.fetch(
    new Request("https://x.test/api/remove", { method: "POST", body: new URLSearchParams({ email: "WEG@voorbeeld.nl", lang: "nl" }) }),
    env,
  );
  assert.equal(res.status, 303);
  assert.equal(res.headers.get("location"), "/privacy.html#verwijderd");
  assert.equal(env.WAITLIST.m.size, 0);
});

test("a Dutch form error stays Dutch even when the browser prefers English", async () => {
  const res = await worker.fetch(
    new Request("https://x.test/?fout=email", { headers: { "accept-language": "en-US,en;q=0.9" } }),
    mkEnv(),
  );
  assert.equal(res.status, 200);
});

test("hero visual: both home pages load hero.js, fonts are self-hosted, no third-party hosts", () => {
  for (const p of ["index.html", "en/index.html"]) {
    const html = readFileSync(new URL(`../public/${p}`, import.meta.url), "utf8");
    assert.ok(html.includes('src="/hero.js"') && html.includes('id="hero-stage"') && html.includes('role="img"'));
    assert.ok(!/https?:\/\/(?!www\.w3\.org)/.test(html));
  }
  const css = readFileSync(new URL("../public/style.css", import.meta.url), "utf8");
  assert.ok(!/https?:\/\//.test(css) && !css.includes("prefers-color-scheme"));
  for (const f of ["fonts/Geist-Variable.woff2", "fonts/GeistMono-Variable.woff2", "fonts/LICENSE.txt", "hero.js"]) readFileSync(new URL(`../public/${f}`, import.meta.url));
});
