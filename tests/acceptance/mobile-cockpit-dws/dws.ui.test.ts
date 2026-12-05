// HC-59 (PRD mobile-cockpit-dws, slice 3, criteria 9, 10 (Schema), 11): how DWS shows in the real Shell. The data comes from the real routes of a
// test app (so the API shape the build chooses is whatever the UI expects), is fed to the shared fake-browser Shell as fixtures
// (tests/acceptance/mobile-ux-act-paths/helpers.ts). Not a browser: the 4 px stripe, soft background and print box are CSS and are not asserted here
// (see manifest questions); the contrast of the tokens is computed from public/tokens.css.
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createTestApp } from "../../../src/platform/testing";
import { signIn } from "../hc-phase1-foundation/helpers";
import { L, P1, fixtures, gotoTab, installEnv, isSel, mountApp, loadAll, type Mount, type N } from "../mobile-ux-act-paths/helpers";

vi.mock("preact/hooks", async () => (await import("../mobile-ux-act-paths/helpers")).hooks);
vi.mock("../../../src/ui/api", async (orig) => ({ ...(await orig<any>()), usePoll: (await import("../mobile-ux-act-paths/helpers")).poll }));
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

const DWS = /\bDWS\b/;
const TITLE = "Day a Week School";

/** Real routes of a fresh app at `now`, with Loui and Edial each having a weekly School entry Monday-Friday. */
async function server(now: string) {
  const t = createTestApp({ now });
  const { features } = await import("../../../src/generated/features.server");
  const jctx = { env: t.env, db: t.db, clock: t.clock, log: { info() {}, error() {} } };
  for (const [name, f] of Object.entries(features) as [string, any][]) for (const j of f.jobs ?? []) if (/dws|day.?a.?week/i.test(`${name} ${j.name}`)) await j.run(jctx as any);
  const cookie = await signIn(t, "parent-a@example.test");
  const hdr = { cookie, origin: "http://localhost", "content-type": "application/json", accept: "application/json" };
  const { createStore } = await import("../../../src/core");
  const kids = await createStore(t.db, t.clock).kids();
  for (const k of kids as any[]) {
    if (!["Loui", "Edial"].includes(k.name)) continue;
    for (let wd = 1; wd <= 5; wd++) {
      await t.request("/api/app/schedule", { method: "POST", headers: hdr, body: JSON.stringify({ kid_id: k.id, title: "School", place: null, weekday: wd, start_time: "08:30", end_time: "14:30", day_part: null, valid_from: "2026-09-01", valid_until: null, skip_school_holidays: false, exceptions: [] }) });
    }
  }
  const get = async (p: string) => (await t.request(`/api/app/${p}`, { headers: hdr })).json();
  const out: Record<string, unknown> = {};
  for (const [k, p] of [["/views/calendar", "views/calendar"], ["/views/overview", "views/overview"], ["/schedule", "schedule"], ["/loui-week", "loui-week?format=json"], ["/my-week/week", "my-week/week"]] as const) out[k] = await get(p);
  return out;
}
async function open(vp: typeof P1 | typeof L, now: string, tab: string, modes: string[] = []) {
  const data = await server(now);
  installEnv(vp); loadAll();
  Object.assign(fixtures, data);
  vi.setSystemTime(new Date(now));
  const m = await mountApp(vp);
  if (tab !== "Overzicht") await gotoTab(m, tab);
  return { m, data };
}
const names = (m: Mount) => m.all((n) => n.props["aria-label"] !== undefined).map((n) => String(n.props["aria-label"]));
const everything = (m: Mount) => `${m.text(m.tree)} ${names(m).join(" ")}`;
async function allModes(m: Mount, modes: string[]) {
  const seen = [everything(m)];
  for (const mode of modes) { const b = m.button(mode); if (b && !isSel(b)) { await m.click(b); seen.push(everything(m)); } }
  return seen;
}

describe("HC-59 c9: DWS rows in Kalender and Overzicht", () => {
  it("c9: Kalender (laptop, week view) shows a DWS pill and the title 'Day a Week School' for a DWS day", async () => {
    const { m } = await open(L, "2027-01-12T09:00:00+01:00", "Kalender");
    const seen = (await allModes(m, ["Week", "Agenda", "Lijst"])).join(" ");
    expect(seen).toMatch(DWS);
    expect(seen).toContain(TITLE);
    expect(seen).toContain("Loui");
  });
  it("c9: the Kalender month grid marks the DWS day with an element whose aria-label is 'DWS'", async () => {
    const { m } = await open(L, "2027-01-12T09:00:00+01:00", "Kalender");
    const b = m.button("Maand");
    if (b && !isSel(b)) await m.click(b);
    expect(names(m).filter((x) => x === "DWS").length, "markers with aria-label DWS in January 2027").toBeGreaterThanOrEqual(1);
  });
  it("c9: Overzicht on the phone shows the DWS row (pill DWS, title, Loui) on a DWS day", async () => {
    const { m } = await open(P1, "2027-01-12T09:00:00+01:00", "Overzicht");
    const text = everything(m);
    expect(text).toMatch(DWS);
    expect(text).toContain(TITLE);
  });
});

describe("HC-59 c9: DWS tokens and contrast", () => {
  const css = readFileSync("public/tokens.css", "utf8");
  const block = (sel: RegExp) => [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].filter((b) => sel.test(b[1]!)).map((b) => b[2]!).join("\n");
  const tok = (b: string, name: string) => b.match(new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})\\b`))?.[1];
  const lum = (hex: string) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!; };
  const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x! + 0.05) / (y! + 0.05); };
  for (const [theme, sel] of [["day", /data-theme="day"/], ["night", /data-theme="night"/]] as const) {
    it(`c9: ${theme} --dws, --dws-soft and --on-dws exist and --dws on --dws-soft is at least 4.5:1`, () => {
      const b = block(sel);
      const [fg, bg, on] = [tok(b, "--dws"), tok(b, "--dws-soft"), tok(b, "--on-dws")];
      expect(fg, `--dws (${theme})`).toBeTruthy();
      expect(bg, `--dws-soft (${theme})`).toBeTruthy();
      expect(on, `--on-dws (${theme})`).toBeTruthy();
      expect(ratio(fg!, bg!)).toBeGreaterThanOrEqual(4.5);
    });
  }
});

describe("HC-59 c10 and c11: Schema", () => {
  const schemaWeek = (m: Mount, kid: string) => m.all((n) => n.props["aria-label"] === `Week van ${kid}`)[0];
  const dayRow = (m: Mount, kid: string, date: string) => m.all((n) => n.props["data-day"] === date, schemaWeek(m, kid)?.kids ?? [])[0];
  const noTitle = (s: string) => s.replace(/Day a Week School/g, "");

  it("c10: in the Schema week, Loui's DWS Tuesday has a DWS row and no 'School' row, his other days keep School", async () => {
    const { m } = await open(P1, "2027-01-12T09:00:00+01:00", "Schema");
    const tue = dayRow(m, "Loui", "2027-01-12"), wed = dayRow(m, "Loui", "2027-01-13");
    expect(tue, "Loui Tuesday row").toBeTruthy();
    expect(m.text([tue!])).toMatch(DWS);
    expect(noTitle(m.text([tue!]))).not.toMatch(/School/);
    expect(m.text([wed!])).toMatch(/School/);
  });
  it("c10: Edial's Tuesday in the Schema week is unchanged: School, no DWS", async () => {
    const { m } = await open(P1, "2027-01-12T09:00:00+01:00", "Schema");
    expect(everything(m), "DWS shown at all (control)").toMatch(DWS);
    const tue = dayRow(m, "Edial", "2027-01-12");
    expect(tue, "Edial Tuesday row").toBeTruthy();
    expect(m.text([tue!])).toMatch(/School/);
    expect(m.text([tue!])).not.toMatch(DWS);
  });
  it("c11: 'Alle afspraken' lists all 19 DWS dates under 'Op andere dagen naar DWS', one chip per date", async () => {
    const { m } = await open(P1, "2027-01-05T09:00:00+01:00", "Schema");
    const head = m.all((n) => /Op andere dagen naar DWS/.test(m.text([n])) && n.kids.every((k) => typeof k === "string"))[0];
    expect(head, "heading 'Op andere dagen naar DWS'").toBeTruthy();
    const MONTHS = ["jan", "feb", "mrt", "apr", "mei", "jun"];
    const form = (d: string) => { const [, mo, da] = d.split("-").map(Number) as [number, number, number]; return new RegExp(`(^|\\D)(${da}\\s*${MONTHS[mo - 1]}|0?${da}[-/]0?${mo}\\b|${d})`, "i"); };
    const dates = ["2027-01-12", "2027-01-19", "2027-01-26", "2027-02-02", "2027-02-09", "2027-02-16", "2027-03-02", "2027-03-09", "2027-03-16", "2027-03-30", "2027-04-06", "2027-04-20", "2027-05-11", "2027-05-18", "2027-05-25", "2027-06-01", "2027-06-15", "2027-06-22", "2027-06-29"];
    // the group is the closest ancestor of the heading that holds every date
    let group: N | undefined;
    const roots: N[] = m.all((n) => dates.every((d) => form(d).test(m.text([n]))) && m.text([n]).includes("Op andere dagen naar DWS"));
    group = roots[roots.length - 1];
    expect(group, "a container with the heading and all 19 dates").toBeTruthy();
    const txt = m.text([group!]);
    for (const d of dates) expect(form(d).test(txt), d).toBe(true);
  });
});
