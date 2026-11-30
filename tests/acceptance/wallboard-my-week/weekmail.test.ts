// HC-37 slice B (PRD wallboard-my-week c18-c23): the Saturday mail "de komende week" to Dan. Public surface: createTestApp() with its injectable
// clock, the registered feature jobs (the job `weekmail` of ADR 0016, found by name; also the PAUSED value), the HTTP outbox claim
// (payload.to/subject/text/html) and the stand-in outbox after drainOutbox. c24 is manual (Gmail print preview).
// Not locked (manifest questions): retry/uncertain-item semantics (c20 second half), byte-identical digest (c21, covered by the digest suites).
import { describe, expect, it } from "vitest";
import { createTestApp } from "../../../src/platform/testing";
import { drainOutbox } from "../hc-connectors-delivery/fakes";
import { claimMail, DELIVERY, flat, strip } from "./helpers";

const DAN = "parent-a@example.test";
const PARTNER = "parent-b@example.test";
const APP = "https://app.test";
const SAT = "2026-12-05T07:00:00+01:00";

async function setup(now: string, env: Record<string, string> = {}) {
  const t = createTestApp({ now, env: env as any });
  t.standins.outbox.sent.length = 0; // the stand-in outbox is shared between apps in one process
  (t.env as any).DELIVERY_TOKEN ??= DELIVERY;
  const { createStore } = await import("../../../src/core");
  const { features } = await import("../../../src/generated/features.server");
  const all = Object.entries(features).flatMap(([name, f]: [string, any]) => (f.jobs ?? []).map((j: any) => ({ feature: name, ...j })));
  const pick = (re: RegExp) => all.filter((j) => re.test(`${j.feature} ${j.name}`));
  const errors: string[] = [];
  const ctx = { env: t.env, db: t.db, clock: t.clock, log: { info() {}, error: (...a: unknown[]) => { errors.push(a.map(String).join(" ")); } } };
  const runJobs = async (jobs: any[]) => { let thrown: unknown; for (const j of jobs) { try { await j.run(ctx as any); } catch (e) { thrown = e; } } return thrown; };
  const weekmail = () => { const j = pick(/week.?mail/i); if (j.length === 0) throw new Error("no registered feature job whose feature or name contains 'weekmail'"); return j; };
  const store = createStore(t.db, t.clock);
  const run = async () => runJobs(weekmail());
  const runDigest = async () => runJobs(pick(/digest/i));
  /** Runs the job at every quarter of an hour of that local day from `from` to `to` (HH:MM, +01:00 or +02:00 as given). */
  const day = async (date: string, offset: string, from = "06:00", to = "12:00") => {
    const [fh, fm] = from.split(":").map(Number), [th, tm] = to.split(":").map(Number);
    for (let m = fh! * 60 + fm!; m <= th! * 60 + tm!; m += 15) {
      t.clock.set(`${date}T${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}:00${offset}`);
      await run();
    }
  };
  const queued = async () => claimMail({ t });
  return { t, store, run, runDigest, day, queued, errors, sent: () => t.standins.outbox.sent as any[] };
}

async function seedWeek(s: Awaited<ReturnType<typeof setup>>) {
  const kids = await s.store.kids();
  const id = (n: string) => kids.find((k: any) => k.name === n)!.id as string;
  const date = (title: string, start: string, kind: any, kidId?: string) => s.store.createDate({ title, start, allDay: true, kind, visibility: "family", status: "confirmed", ...(kidId ? { kidId } : {}) });
  await date("Toets Loui volgende week", "2026-12-09", "test", id("Loui"));
  await date("Toets Edial volgende week", "2026-12-10", "test", id("Edial"));
  await date("Toets deze week al voorbij", "2026-12-03", "test", id("Loui"));
  await date("Toets over twee weken", "2026-12-16", "test", id("Loui"));
  return { loui: id("Loui"), edial: id("Edial") };
}

describe("HC-37 slice B: when the mail is queued (revised 2026-11-30: Saturday 07:00 Amsterdam, first job tick of that hour, no jitter)", () => {
  it("c18: Saturday 2026-12-05 07:00 Amsterdam queues exactly one mail, to Dan only; the 06:45 run and Friday/Sunday queue nothing", async () => {
    const s = await setup("2026-12-05T06:45:00+01:00");
    await s.run();
    expect(await s.queued(), "06:45").toHaveLength(0);
    await s.day("2026-12-04", "+01:00");
    await s.day("2026-12-06", "+01:00");
    expect(await s.queued(), "Friday and Sunday").toHaveLength(0);
    await s.day("2026-12-05", "+01:00", "06:00", "07:45");
    const mails = await s.queued();
    expect(mails, "queued within the 07:xx hour").toHaveLength(1);
    expect(mails[0]!.to).toBe(DAN);
    expect(JSON.stringify(mails)).not.toContain(PARTNER);
  });

  it("c18: the very first tick of the 07:xx hour queues it (no wait until 08:00, no jitter): a single run at 07:00 is enough", async () => {
    const s = await setup("2026-12-05T06:45:00+01:00");
    await s.run();
    s.t.clock.set("2026-12-05T07:00:00+01:00");
    await s.run();
    expect(await s.queued()).toHaveLength(1);
  });

  it("c18: when the first tick of the hour is later (07:30, 07:59) the mail is queued then, still before 08:00", async () => {
    for (const hhmm of ["07:30", "07:59"]) {
      const s = await setup("2026-12-05T06:45:00+01:00");
      await s.run();
      s.t.clock.set(`2026-12-05T${hhmm}:00+01:00`);
      await s.run();
      expect(await s.queued(), hhmm).toHaveLength(1);
    }
  });

  it("c18: at-most-once: further ticks of the 07:xx hour and the rest of the day add no second mail", async () => {
    const s = await setup("2026-12-05T06:45:00+01:00");
    await s.day("2026-12-05", "+01:00", "06:45", "07:00");
    for (const hhmm of ["07:15", "07:30", "07:45", "07:59"]) { s.t.clock.set(`2026-12-05T${hhmm}:00+01:00`); await s.run(); }
    const early = await s.queued();
    await s.day("2026-12-05", "+01:00", "08:00", "12:00");
    const late = await s.queued();
    expect(early, "queued within the 07:xx hour").toHaveLength(1);
    expect(late, "nothing more afterwards").toHaveLength(0);
  });

  it("c18: it fires once in the local 07:xx hour across both DST changes (Saturdays 2026-10-31 and 2027-04-03, and the Saturdays before the changes)", async () => {
    for (const [date, off] of [["2026-10-24", "+02:00"], ["2026-10-31", "+01:00"], ["2027-03-27", "+01:00"], ["2027-04-03", "+02:00"]] as const) {
      const s = await setup(`${date}T05:00:00${off}`);
      await s.day(date, off, "05:00", "06:45"); // 06:45 local: not yet
      expect(await s.queued(), `${date} before 07:00`).toHaveLength(0);
      await s.day(date, off, "07:00", "07:45"); // the whole slot is the 07:xx hour
      const early = await s.queued();
      await s.day(date, off, "08:00", "10:00");
      const late = await s.queued();
      expect([...early, ...late], date).toHaveLength(1);
      expect(early, `${date} queued within the 07:xx hour`).toHaveLength(1);
      expect(early[0]!.to).toBe(DAN);
    }
  });

  it("c18: every other weekday, 06:00 to 12:00, queues nothing", async () => {
    const s = await setup("2026-12-07T06:00:00+01:00");
    for (const d of ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-13"]) await s.day(d, "+01:00", "06:00", "12:00");
    expect(await s.queued(), "no other weekday").toHaveLength(0);
    // control: the Saturday of that week queues its one mail in the 07:xx hour
    await s.day("2026-12-12", "+01:00", "06:00", "07:45");
    expect(await s.queued(), "Saturday 07:xx").toHaveLength(1);
  });
});

describe("HC-37 slice B: what the mail says", () => {
  it("c19: on Saturday 5 December the mail covers Monday 7 to Sunday 13 December, with week number and range in the subject", async () => {
    const s = await setup(SAT, { APP_URL: APP });
    await seedWeek(s);
    await s.day("2026-12-05", "+01:00", "07:00", "09:00");
    const [m] = await s.queued();
    expect(m!.subject).toMatch(/Week 50/i);
    expect(m!.subject).toMatch(/7\s*t\/m\s*13\s*december/i);
    const text = flat(m!.text + " " + strip(m!.html));
    expect(text).toContain("Toets Loui volgende week");
    expect(text).toContain("Toets Edial volgende week");
    expect(text).not.toContain("Toets deze week al voorbij");
    expect(text).not.toContain("Toets over twee weken");
  });

  it("c19: each kid has a section with first name, and a page break separates the kids", async () => {
    const s = await setup(SAT, { APP_URL: APP });
    await seedWeek(s);
    await s.day("2026-12-05", "+01:00", "07:00", "09:00");
    const [m] = await s.queued();
    const text = flat(m!.text);
    expect(text).toContain("Loui");
    expect(text).toContain("Edial");
    // a page break (inline style) sits between the two kids' sections, wherever each section starts and ends
    const il = m!.html.indexOf("Toets Loui volgende week"), ie = m!.html.indexOf("Toets Edial volgende week");
    expect(il).toBeGreaterThan(-1);
    expect(ie).toBeGreaterThan(-1);
    const [lo, hi] = [Math.min(il, ie), Math.max(il, ie)];
    expect(m!.html.slice(lo, hi), "a page break between the two kids").toMatch(/page-break-(before|after)\s*:\s*always|break-(before|after)\s*:\s*page/i);
  });

  it("c19: at most 7 tasks per kid, due next week, with '+N meer'; overdue open ones come along", async () => {
    const s = await setup(SAT, { APP_URL: APP });
    const k = await seedWeek(s);
    for (let i = 1; i <= 9; i++) await s.store.createCard({ title: `Opdracht ${String(i).padStart(2, "0")}`, type: "taak", kidId: k.loui, due: "2026-12-09" } as any);
    await s.store.createCard({ title: "Taak te laat", type: "taak", kidId: k.edial, due: "2026-11-25" } as any);
    await s.store.createCard({ title: "Taak volgende maand", type: "taak", kidId: k.edial, due: "2027-01-20" } as any);
    await s.day("2026-12-05", "+01:00", "07:00", "09:00");
    const [m] = await s.queued();
    for (const body of [flat(m!.text), flat(strip(m!.html))]) {
      for (let i = 1; i <= 7; i++) expect(body).toContain(`Opdracht 0${i}`);
      expect(body).not.toContain("Opdracht 08");
      expect(body).toMatch(/\+\s*2\s*meer/);
      expect(body).toContain("Taak te laat");
      expect(body).not.toContain("Taak volgende maand");
    }
  });

  it("c19: no notes, no owners of cards, no token in the mail", async () => {
    const s = await setup(SAT, { APP_URL: APP });
    const k = await seedWeek(s);
    await s.store.createCard({ title: "Taak met notitie", type: "taak", kidId: k.loui, due: "2026-12-09", notes: "GEHEIME-NOTITIE-XYZ" } as any);
    await s.store.createCard({ title: "Ouderkaart Facturen", owner: "Partner", due: "2026-12-09" } as any);
    await s.day("2026-12-05", "+01:00", "07:00", "09:00");
    const [m] = await s.queued();
    const all = JSON.stringify(m);
    expect(all).toContain("Taak met notitie");
    expect(all).not.toContain("GEHEIME-NOTITIE-XYZ");
    expect(all).not.toContain("Ouderkaart Facturen");
    expect(all).not.toMatch(/[?#&]t=|\/wall#/);
  });
});

describe("HC-37 slice B: once per week, recipients, kill switch", () => {
  it("c20: running the job many times on the Saturday, also after delivery, gives one mail per week; the next Saturday gets its own", async () => {
    const s = await setup(SAT);
    await seedWeek(s);
    await s.day("2026-12-05", "+01:00", "07:00", "12:00");
    await s.run();
    await drainOutbox(s.t);
    expect(s.sent().filter((x) => x.to === DAN)).toHaveLength(1);
    await s.day("2026-12-05", "+01:00", "12:15", "14:00");
    await s.run();
    await drainOutbox(s.t);
    expect(s.sent().filter((x) => x.to === DAN), "still one after more runs and a second delivery pass").toHaveLength(1);
    await s.day("2026-12-12", "+01:00", "07:00", "09:00");
    await drainOutbox(s.t);
    expect(s.sent().filter((x) => x.to === DAN), "next week, next mail").toHaveLength(2);
  });

  it("c21: with PARENTS lacking Dan nothing is sent and the job reports an error", async () => {
    const s = await setup(SAT, { PARENTS: JSON.stringify([{ email: PARTNER, owner: "Partner" }]) });
    await seedWeek(s);
    let thrown: unknown;
    for (let m = 7 * 60; m <= 9 * 60; m += 15) {
      s.t.clock.set(`2026-12-05T${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}:00+01:00`);
      thrown = (await s.run()) ?? thrown;
    }
    expect(await s.queued()).toHaveLength(0);
    expect(s.sent()).toHaveLength(0);
    expect(thrown !== undefined || s.errors.length > 0, "a clear error (thrown or logged)").toBe(true);
  });

  it("c21: the partner never receives the weekmail, even when both parents are configured", async () => {
    const s = await setup(SAT);
    await s.day("2026-12-05", "+01:00", "07:00", "09:00");
    const mails = await s.queued();
    expect(mails.length).toBeGreaterThan(0);
    expect(mails.map((m) => m.to)).toEqual([DAN]);
  });

  it("c22: PAUSED=weekmail queues no weekmail on Saturday and the digest on Sunday is still queued", async () => {
    const s = await setup(SAT, { PAUSED: "weekmail" });
    await s.day("2026-12-05", "+01:00", "07:00", "09:00");
    expect(await s.queued()).toHaveLength(0);
    s.t.clock.set("2026-12-06T07:00:00+01:00");
    await s.runDigest();
    const mails = await s.queued();
    expect(mails.map((m) => m.to).sort()).toEqual([DAN, PARTNER]);
    expect(mails[0]!.subject).toMatch(/^Parent OS: week van /);
  });

  it("c22: PAUSED=digest does not stop the weekmail, and the digest is stopped", async () => {
    const s = await setup(SAT, { PAUSED: "digest" });
    await s.day("2026-12-05", "+01:00", "07:00", "09:00");
    expect(await s.queued()).toHaveLength(1);
    s.t.clock.set("2026-12-06T07:00:00+01:00");
    await s.runDigest();
    expect(await s.queued()).toHaveLength(0);
  });
});

describe("HC-37 slice B: the mail markup", () => {
  it("c23: email-safe tables with inline styles, a text part, no script or external resource; text from titles is escaped", async () => {
    const s = await setup(SAT, { APP_URL: APP });
    const k = await seedWeek(s);
    await s.store.createCard({ title: "<b>Vet</b> & <script>alert(1)</script>", type: "taak", kidId: k.loui, due: "2026-12-09" } as any);
    await s.day("2026-12-05", "+01:00", "07:00", "09:00");
    const [m] = await s.queued();
    expect(typeof m!.html).toBe("string");
    expect(typeof m!.text).toBe("string");
    expect(m!.text.length).toBeGreaterThan(20);
    expect(m!.text).not.toMatch(/<table/i);
    expect(m!.html).toMatch(/<table/i);
    expect(m!.html).toMatch(/style="/i);
    expect(m!.html).not.toMatch(/<script|<link\b|@import/i);
    expect(m!.html).not.toMatch(/<(div|ul|ol|li|section|article|iframe|form)\b/i);
    expect(m!.html).not.toContain("<b>Vet</b>");
    expect(m!.html).toContain("&lt;b&gt;Vet&lt;/b&gt;");
    expect(m!.html).not.toContain("<script>alert");
  });

  it("c23: with an https APP_URL the mail links 'Print in de app' to the app; with none or http there is no link at all", async () => {
    const hrefs = (html: string) => [...html.matchAll(/href\s*=\s*["']([^"']*)["']/gi)].map((x) => x[1]!);
    const withUrl = await setup(SAT, { APP_URL: APP });
    await withUrl.day("2026-12-05", "+01:00", "07:00", "09:00");
    const [a] = await withUrl.queued();
    expect(flat(strip(a!.html))).toContain("Print in de app");
    expect(hrefs(a!.html).length).toBeGreaterThan(0);
    for (const h of hrefs(a!.html)) expect(h.startsWith(APP), h).toBe(true);
    for (const url of ["", "http://app.test"]) {
      const s = await setup(SAT, { APP_URL: url });
      await s.day("2026-12-05", "+01:00", "07:00", "09:00");
      const [m] = await s.queued();
      expect(m, `a mail is still queued with APP_URL='${url}'`).toBeTruthy();
      expect(hrefs(m!.html), `APP_URL='${url}'`).toHaveLength(0);
    }
  });
});

describe("HC-37 slice B: print layout of the mail (c24 is manual; this is only the checkable precondition)", () => {
  it("c24: no table or cell is fixed wider than an A4 landscape page (about 1000px), so columns cannot be cut off by a fixed width", async () => {
    const s = await setup(SAT, { APP_URL: APP });
    await seedWeek(s);
    await s.day("2026-12-05", "+01:00", "07:00", "09:00");
    const [m] = await s.queued();
    expect(m!.html).toMatch(/<table/i);
    const widths = [...m!.html.matchAll(/(?:\swidth\s*=\s*["']?|[;"'\s]width\s*:\s*)(\d+)(?:px)?(?![\d%])/gi)].map((x) => Number(x[1]));
    for (const w of widths) expect(w, `fixed width ${w}`).toBeLessThanOrEqual(1050);
  });
});
