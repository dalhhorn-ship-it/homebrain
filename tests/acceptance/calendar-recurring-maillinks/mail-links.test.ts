// HC-28 slice 3 (PRD calendar-recurring-maillinks): "Open mail" links (c17-c20) and triage rfcMessageId (c20).
// Data goes in through the automation triage API (POST /api/automation/v1/runs/:id/mails with rfcMessageId) and the store; the views JSON
// is read back from the real /api/app/views/* and fed to the Shell as poll fixtures, so no view field names are assumed.
// "Important" is not defined in the PRD (manifest question): the items here are Dates of kind test. Not locked: inspector and review
// item placement (c17 only checks the agenda card), c21 prompt fixture run (needs a model), c22 sanitiser wording.
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fixtures, stubFetch, textOf, nameOf, type Mount, type N } from "../ipad-kanban-layout/harness";
import { goto, mountShell } from "../ipad-kanban-layout/shell";
import { SCHOOL as SENDER, SENT_KLASSENBRIEF, item, setup as triageSetup } from "../hc-phase1-triage/helpers";
import { signIn } from "../hc-phase1-foundation/helpers";

vi.mock("preact/hooks", async () => (await import("../ipad-kanban-layout/harness")).hooksMock);
vi.mock("../../../src/ui/api", async (orig) => ({ ...(await orig<any>()), usePoll: (await import("../ipad-kanban-layout/harness")).pollMock }));

beforeEach(() => { stubFetch(); });
afterEach(() => { vi.unstubAllGlobals(); });

const NOW = "2026-12-05T10:00:00+01:00";
const RFC = "CAxyz123abc@mail.example.test";
const proposal = (title = "Topografie Groningen") => ({
  summary: ["Er is een toets.", "Leer de hoofdsteden.", "Succes allemaal."],
  items: [item("test", title, { day: 7, month: 12 })],
});
async function post(s: Awaited<ReturnType<typeof triageSetup>>, messageId: string, extra: Record<string, unknown>, title?: string) {
  const { runId } = await s.startRun();
  const res = await s.call("POST", `/runs/${runId}/mails`, { messageId, from: SENDER, subject: "Klassenbrief", sentAt: SENT_KLASSENBRIEF, proposal: proposal(title), ...extra });
  return { status: res.status, body: await s.json(res) };
}
const viewsText = async (s: Awaited<ReturnType<typeof triageSetup>>) => {
  const cookie = await signIn(s.t, "parent-a@example.test");
  const out: Record<string, any> = {};
  for (const v of ["overview", "tasks", "calendar", "tests", "news"]) out[v] = await (await s.t.request(`/api/app/views/${v}`, { headers: { cookie } })).json();
  return out;
};
const anchors = (m: Mount, from?: (N | string)[]) => m.all((n) => n.tag === "a" && /Open mail/i.test(`${textOf(n)} ${n.props["aria-label"] ?? ""}`), from);
const cardOf = (m: Mount, title: string) => m.byAttr("data-kind").find((n) => textOf(n).includes(title))!;
const mountWith = async (views: Record<string, any>) => {
  for (const k of Object.keys(fixtures)) delete fixtures[k];
  for (const [k, v] of Object.entries(views)) fixtures[`/views/${k}`] = v;
  return mountShell();
};

describe("HC-28 triage rfcMessageId", () => {
  it("c20: a triage POST with rfcMessageId is stored and returned by the views; without it the POST still validates", async () => {
    const s = await triageSetup(NOW);
    const a = await post(s, "gm-1", { rfcMessageId: RFC });
    expect(a.status).toBeLessThan(300); expect(a.status).toBeGreaterThanOrEqual(200);
    expect(JSON.stringify(await viewsText(s))).toContain(RFC);
    const b = await post(s, "gm-2", {}, "Spelling toets");
    expect(b.status).toBeLessThan(300);
  });

  it("c20: a malformed rfcMessageId (space, over 300 chars, control character) is rejected or dropped, never stored", async () => {
    const s = await triageSetup(NOW);
    const bad = ["has space@example.test", `${"a".repeat(300)}@example.test`, "ctrl\u0007char@example.test", "new\nline@example.test"];
    let n = 0;
    for (const id of bad) {
      const r = await post(s, `gm-bad-${n++}`, { rfcMessageId: id }, `Toets ${n}`);
      if (r.status >= 400) { expect(r.status, JSON.stringify(id).slice(0, 30)).toBeLessThan(500); continue; }
      expect(JSON.stringify(await viewsText(s)), JSON.stringify(id).slice(0, 30)).not.toContain(id.trim().slice(0, 40));
    }
    // and a well-formed id is still accepted in the same app (so the rejection above is about the value, not the field)
    const ok = await post(s, "gm-good", { rfcMessageId: RFC }, "Goede toets");
    expect(ok.status).toBeLessThan(300);
  });
});

describe("HC-28 triage prompt and sanitising", () => {
  it("c21: the triage prompt tells the run to pass the RFC Message-ID as rfcMessageId (static check; the prompt fixture run itself needs a model)", () => {
    const prompt = readFileSync("automation/triage/PROMPT.md", "utf8");
    expect(prompt).toContain("rfcMessageId");
    expect(prompt).toMatch(/Message-ID/i);
  });

  it("c22: URLs in a mail-derived summary are still stripped when the mail carries an rfcMessageId", async () => {
    const s = await triageSetup(NOW);
    const r = await post(s, "gm-url", { rfcMessageId: RFC, proposal: { summary: ["Zie https://evil.example/pad?x=1 voor info.", "Tweede punt.", "Derde punt."], items: [] } });
    expect(r.status).toBeLessThan(300); expect(r.status).toBeGreaterThanOrEqual(200);
    const news = JSON.stringify((await viewsText(s)).news);
    expect(news).toContain("Tweede punt");
    expect(news).not.toMatch(/https?:\/\//); expect(news).not.toContain("evil.example");
  });
});

describe("HC-28 Open mail anchor (Overzicht agenda card)", () => {
  it("c17: an item with a stored RFC Message-ID gets an Open mail anchor with the exact rfc822msgid URL, new tab, rel noopener", async () => {
    const s = await triageSetup(NOW);
    expect((await post(s, "gm-1", { rfcMessageId: RFC })).status).toBeLessThan(300);
    const m = await mountWith(await viewsText(s));
    const card = cardOf(m, "Topografie Groningen");
    expect(card, "agenda card for the triaged test").toBeTruthy();
    const a = anchors(m, [card]);
    expect(a).toHaveLength(1);
    expect(a[0]!.props.href).toBe(`https://mail.google.com/mail/u/0/#search/rfc822msgid%3A${encodeURIComponent(RFC)}`);
    expect(a[0]!.props.target).toBe("_blank");
    expect(String(a[0]!.props.rel)).toContain("noopener");
  });

  it("c18: an item whose mail source has only a Gmail message id links to the assistant account and says so", async () => {
    const s = await triageSetup(NOW);
    await s.store.createDate({ title: "Spelling toets", start: "2026-12-09", allDay: true, kind: "test", visibility: "family", status: "confirmed", source: { kind: "mail", ref: "18c0ffee1234abcd" } } as any);
    const m = await mountWith(await viewsText(s));
    const a = anchors(m, [cardOf(m, "Spelling toets")]);
    expect(a).toHaveLength(1);
    expect(String(a[0]!.props.href)).toContain("18c0ffee1234abcd");
    expect(String(a[0]!.props.href)).not.toContain("rfc822msgid");
    expect(`${textOf(a[0]!)} ${nameOf(a[0]!)}`).toContain("assistentaccount");
  });

  it("c19: an item without a mail source link has no Open mail element, next to one that has", async () => {
    const s = await triageSetup(NOW);
    await s.store.createDate({ title: "Rekentoets", start: "2026-12-10", allDay: true, kind: "test", visibility: "family", status: "confirmed" } as any);
    expect((await post(s, "gm-1", { rfcMessageId: RFC })).status).toBeLessThan(300);
    const m = await mountWith(await viewsText(s));
    expect(anchors(m, [cardOf(m, "Topografie Groningen")])).toHaveLength(1);
    expect(anchors(m, [cardOf(m, "Rekentoets")])).toHaveLength(0);
  });
});
