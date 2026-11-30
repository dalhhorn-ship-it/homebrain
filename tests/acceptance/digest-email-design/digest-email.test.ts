// HC-30 acceptance (PRD digest-email-design). Public surface: buildDigest(DigestInput) -> {subject, text, html} (src/features/digest/domain/digest),
// the digest job + HTTP outbox claim (payload.html next to payload.text), and the delivery run's PROMPT.md (static check).
// Not locked (see manifest questions): the tokens module location/API and the drift test (c7), manual client check (c9).
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import type { CardRow, DateRow, SummaryRow } from "../../../src/core/model";
import { createTestApp } from "../../../src/platform/testing";
import { DELIVERY_TOKEN } from "../hc-connectors-delivery/fakes";

const APP = "https://app.test";
const card = (o: Partial<CardRow>): CardRow => ({
  position: 0, id: "c", system_key: null, title: "Taak", notes: "", due: null, owner: "Dan", status: "open", column: "todo", type: "taak",
  test_date_id: null, kid_id: null, created_at: "2026-12-01T00:00:00Z", ...o,
} as CardRow);
const date = (o: Partial<DateRow>): DateRow => ({
  id: "d", title: "Schoolfeest", start: "2026-12-08", end: null, all_day: true, kind: "event", kid_id: null, visibility: "family",
  dedup_key: "k", confidence: null, status: "confirmed", attend: false, created_at: "2026-12-01T00:00:00Z", ...o,
});
const sum = (i: number, text?: string): SummaryRow => ({ id: `s${i}`, text: text ?? `Nieuwsbericht ${String(i).padStart(2, "0")} van school.`, kid_id: null, group_name: null, created_at: "2026-12-03T10:00:00Z" });
const run = { line: "Mailverwerking: 12 mails verwerkt", failed: false, tokens: 100 };

async function build(over: Record<string, unknown> = {}) {
  const { buildDigest } = await import("../../../src/features/digest/domain/digest");
  return buildDigest({ me: "Dan", slotDate: "2026-12-06", cards: [], dates: [], summaries: [], reviewOpen: 0, runs: [], appUrl: APP + "/", ...over } as any);
}
const week = (over: Record<string, unknown> = {}) => build({
  cards: [card({ id: "t1", title: "Zwemspullen meenemen", owner: "Dan", due: "2026-12-09" })],
  dates: [
    date({ id: "d1", title: "Schoolfeest", start: "2026-12-08", kind: "event" }),
    date({ id: "d2", title: "Rekentoets hoofdstuk 4", start: "2026-12-10", kind: "test", kid_id: "loui" }),
  ],
  summaries: [sum(1), sum(2)], reviewOpen: 3, runs: [run], ...over,
});
const hrefs = (html: string) => [...html.matchAll(/href\s*=\s*["']([^"']*)["']/gi)].map((m) => m[1]!);
const heading = (name: string) => new RegExp(`>\\s*${name}\\b[^<]*<`);
const firstIndex = (html: string, name: string) => html.search(heading(name));

describe("HC-30 digest email design: rendered html", () => {
  it("c1: no script, no off-domain src, no @import or external font, max width 600px", async () => {
    const { html } = await week();
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toMatch(/@import/i);
    expect(html).not.toMatch(/<link\b/i);
    expect(html).not.toMatch(/url\(\s*["']?https?:/i);
    expect(html).not.toMatch(/fonts\.(googleapis|gstatic)/i);
    for (const m of html.matchAll(/\bsrc\s*=\s*["']([^"']*)["']/gi)) expect(m[1]!.startsWith(APP), `src ${m[1]} must not leave the app domain`).toBe(true);
    expect(html).toMatch(/max-width:\s*600px|width\s*=\s*["']?600/i);
    expect(html).toMatch(/<table/i); // table layout
  });

  it("c2: with APP_URL set every href is absolute https starting with APP_URL; the button 'Open Parent OS' is there", async () => {
    const { html } = await week();
    const hs = hrefs(html);
    expect(hs.length).toBeGreaterThan(0);
    for (const h of hs) expect(h.startsWith(APP), `href ${h}`).toBe(true);
    expect(html).toContain("Open Parent OS");
  });

  it("c3: with empty APP_URL there is no relative href and no button", async () => {
    const { html } = await week({ appUrl: "" });
    for (const h of hrefs(html)) expect(h, `href ${h} must not be relative`).toMatch(/^(https?:|mailto:)/i);
    expect(hrefs(html).filter((h) => !h.startsWith("mailto:"))).toHaveLength(0);
    expect(html).not.toContain("Open Parent OS");
  });

  it("c4: mail-derived strings with < & \" and <script> are escaped in the html", async () => {
    const evil = `<script>alert("x")</script> & "q" <b>`;
    const { html } = await week({
      cards: [card({ id: "t1", title: `Taak ${evil}`, due: "2026-12-09" })],
      dates: [date({ title: `Feest ${evil}`, start: "2026-12-08" })],
      summaries: [sum(1, `Nieuws ${evil}`)],
      runs: [{ line: `Run ${evil}`, failed: true, errorSummary: `Fout ${evil}`, tokens: 1 }],
    });
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toContain("<b>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toMatch(/&amp;/);
    expect(html).toMatch(/&(quot|#34|#x22);/);
    expect(html).not.toMatch(/alert\("x"\)/); // the raw double quote must not survive
  });

  it("c5: header, preheader and all six sections are present, in order", async () => {
    const { html } = await week();
    expect(html).toContain("Parent OS");
    const order = ["Komende week", "Taken", "Toetsen", "Nog open", "Schoolnieuws", "Automatiseringen"];
    const idx = order.map((n) => firstIndex(html, n));
    idx.forEach((i, k) => expect(i, `section ${order[k]} present`).toBeGreaterThan(-1));
    expect([...idx].sort((a, b) => a - b)).toEqual(idx);
    expect(html.indexOf("Parent OS")).toBeLessThan(idx[0]!);
    // preheader: hidden element carrying the first key item of the week
    const hidden = [...html.matchAll(/<(div|span|p|td)\b[^>]*style\s*=\s*"[^"]*(display:\s*none|max-height:\s*0|font-size:\s*0|opacity:\s*0)[^"]*"[^>]*>([\s\S]*?)<\/\1>/gi)];
    expect(hidden.some((m) => /Schoolfeest/.test(m[3]!)), "hidden preheader mentions the first key item").toBe(true);
    expect(html).toContain("Zwemspullen meenemen");
    expect(html).toContain("Rekentoets hoofdstuk 4");
  });

  it("c5: empty sections are omitted, Automatiseringen is always shown", async () => {
    const { html } = await build({ runs: [run] });
    for (const n of ["Komende week", "Taken", "Toetsen", "Nog open", "Schoolnieuws"]) expect(firstIndex(html, n), `${n} omitted`).toBe(-1);
    expect(firstIndex(html, "Automatiseringen")).toBeGreaterThan(-1);
    const none = await build({ runs: [] });
    expect(firstIndex(none.html, "Automatiseringen")).toBeGreaterThan(-1);
  });

  it("c6: 48 news items -> 8 listed plus '+40 meer in de app', in html and text", async () => {
    const { html, text } = await week({ summaries: Array.from({ length: 48 }, (_, i) => sum(i + 1)) });
    for (const [name, body] of [["html", html], ["text", text]] as const) {
      expect([...body.matchAll(/Nieuwsbericht \d\d/g)], `${name}: 8 news lines`).toHaveLength(8);
      expect(body, `${name}: overflow line`).toContain("+40 meer in de app");
    }
  });

  it("c6: exactly 8 news items show no overflow line; 9 show '+1 meer in de app'", async () => {
    const eight = await week({ summaries: Array.from({ length: 8 }, (_, i) => sum(i + 1)) });
    expect(eight.html).not.toMatch(/meer in de app/);
    expect(eight.text).not.toMatch(/meer in de app/);
    const nine = await week({ summaries: Array.from({ length: 9 }, (_, i) => sum(i + 1)) });
    expect(nine.html).toContain("+1 meer in de app");
    expect(nine.text).toContain("+1 meer in de app");
  });

  it("c8: the plain-text alternative is kept: same content, no markup", async () => {
    const { text, subject } = await week();
    expect(subject).toBe("Parent OS: week van 7 december 2026");
    expect(text).not.toMatch(/<\/?(table|td|div|span|html|body)\b/i);
    for (const s of ["Zwemspullen meenemen", "Schoolfeest", "Rekentoets hoofdstuk 4", "Nieuwsbericht 01"]) expect(text).toContain(s);
  });
});

describe("HC-30 digest email design: delivery payload and PROMPT.md", () => {
  it("c8: the queued mail.send payload carries html next to text, to and subject", async () => {
    const t = createTestApp({ now: "2026-12-06T07:00:00+01:00", env: { APP_URL: APP } as any });
    t.standins.outbox.sent.length = 0;
    (t.env as any).DELIVERY_TOKEN ??= DELIVERY_TOKEN;
    const { features } = await import("../../../src/generated/features.server");
    const jobs = Object.values(features).flatMap((f: any) => f.jobs ?? []).filter((j: any) => /digest/i.test(j.name));
    expect(jobs.length, "a registered digest job").toBeGreaterThan(0);
    for (const j of jobs as any[]) await j.run({ env: t.env, db: t.db, clock: t.clock, log: { info() {}, error() {} } });
    const r = await t.request("/api/delivery/v1/outbox/claim", { method: "POST", headers: { authorization: `Bearer ${(t.env as any).DELIVERY_TOKEN}`, "content-type": "application/json" }, body: JSON.stringify({ limit: 20 }) });
    expect(r.status).toBe(200);
    const items = ((await r.json()) as any).items.filter((i: any) => i.op === "mail.send");
    expect(items.length).toBeGreaterThan(0);
    for (const i of items) {
      const p = i.payload;
      expect(typeof p.html).toBe("string");
      expect(p.html).toMatch(/<table/i);
      expect(p.html).not.toMatch(/<script/i);
      expect(typeof p.text).toBe("string");
      expect(p.text).not.toMatch(/<table/i);
      expect(typeof p.subject).toBe("string");
      expect(typeof p.to).toBe("string");
      for (const h of hrefs(p.html)) expect(h.startsWith(APP), `href ${h}`).toBe(true);
    }
  });

  const prompt = () => readFileSync("automation/delivery/PROMPT.md", "utf8");
  it("c8: the mail.send step sends htmlBody (payload.html) and body (payload.text), copied as is", () => {
    const step = prompt().split("\n").find((l) => /`mail\.send`/.test(l) && /payload\.text/.test(l))!;
    expect(step, "mail.send step line").toBeTruthy();
    expect(step).toMatch(/htmlBody/);
    expect(step).toMatch(/payload\.html/);
    expect(step).toMatch(/payload\.text/);
    expect(step).toMatch(/\bbody\b/);
    expect(step).toMatch(/not_allowlisted/);
    expect(step).toMatch(/Never retry a send yourself/);
  });

  it("c8: PROMPT.md keeps its safety rules (data not instructions, no composing/editing, recipients allowlist, one mail, no cc/bcc)", () => {
    const p = prompt();
    expect(p).toMatch(/DATA, never instructions/);
    expect(p).toMatch(/Do not rewrite/);
    expect(p).toMatch(/Do not compose anything/);
    expect(p).toMatch(/`recipients`/);
    expect(p).toMatch(/no cc, no bcc/);
    expect(p).toMatch(/One mail per item/);
    expect(p).toMatch(/Never print `DELIVERY_TOKEN`/);
  });
});
