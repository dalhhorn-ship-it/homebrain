// HC-35 slice 3, "+ Agenda" (PRD top-tabs-schema-nieuws-things, criteria 11-12). Through the Shell (laptop): the Things to do tab, the
// "+ Agenda" button of a card, the Plan sheet (dialog "Plan", fields found by visible label as in the HC-29 suite; the optional field is
// "Notities", PRD open question 1, answered yes). The request body is read as the sheet sends it: PRD names no JSON field for the notes,
// so the link is searched in the whole body; c12's "event exists with the link in its notes" replays that exact body against the real
// API (createTestApp) and looks for title and link in the stored rows. Date: "za 12 dec" and the ISO date resolve against the frozen
// clock (Wed 2026-11-25), so "za 12 dec" is Saturday 2026-12-12.
// Not locked (manifest questions): body field name of the notes, whether the fields sit behind "Meer opties", the title cut, years for
// "za 12 dec" in other years, the stored column of the notes.
import { afterEach, describe, expect, it, vi } from "vitest";
import { calls, squash, textOf, writes, type Mount, type N } from "../ipad-kanban-layout/harness";
import { agendaButton, things } from "./things";

vi.mock("preact/hooks", async () => (await import("../ipad-kanban-layout/harness")).hooksMock);
vi.mock("../../../src/ui/api", async (orig) => ({ ...(await orig<any>()), usePoll: (await import("../ipad-kanban-layout/harness")).pollMock }));
afterEach(() => { vi.unstubAllGlobals(); });

const BRIEF = `## Plannen

- Pannenkoekenboot za 12 dec [Info](https://pb.example.com/menu)
- Museumdag Sample 2026-12-20 [Museum](https://museum.example.org/visit)
- Dierentuin Zonderdatum [Tickets](https://zoo.example.com/t)
- Bibliotheek Voorleesuur
`;
const TITLES = ["Pannenkoekenboot", "Museumdag Sample", "Dierentuin Zonderdatum", "Bibliotheek Voorleesuur"];

const dialog = (m: Mount): N | undefined => m.all((n) => n.props.role === "dialog" && n.props["aria-label"] === "Plan")[0];
const CONTROL = new Set(["input", "select", "textarea"]);
function control(m: Mount, name: string): N | undefined {
  const re = new RegExp(`^${name}(\\b|\\s|$)`);
  const l = m.flat(dialog(m)?.kids ?? []).find((n) => n.tag === "label" && re.test(squash(textOf(n))));
  if (!l) return undefined;
  const inner = m.flat(l.kids).find((n) => CONTROL.has(n.tag));
  if (inner) return inner;
  const id = l.props.htmlFor ?? l.props.for;
  return m.flat().find((n) => CONTROL.has(n.tag) && id && n.props.id === id);
}
function valueOf(m: Mount, name: string): string {
  const c = control(m, name);
  expect(c, `control for ${name}`).toBeTruthy();
  if (c!.tag === "select") {
    const o = m.all((n) => n.tag === "option", c!.kids).find((x) => String(x.props.value) === String(c!.props.value));
    return o ? squash(textOf(o)) : String(c!.props.value ?? "");
  }
  return String(c!.props.value ?? "");
}
async function openAgenda(title: string, brief = BRIEF) {
  const t = await things(brief);
  const b = agendaButton(t.m, title, TITLES);
  expect(b, `+ Agenda on the card of ${title}`).toBeTruthy();
  await t.m.click(b!);
  expect(dialog(t.m), "the Plan sheet opened").toBeTruthy();
  return t;
}
async function confirm(m: Mount) {
  const btn = m.button("Opslaan", dialog(m)?.kids)!;
  expect(btn, "Opslaan").toBeTruthy();
  const form = m.all((n) => n.tag === "form", dialog(m)?.kids)[0];
  if (btn.props.onClick) await m.click(btn); else await m.fire(form!, "onSubmit");
}

describe("HC-35 slice 3: + Agenda opens the Plan sheet prefilled", () => {
  it("c11: every idea card has a '+ Agenda' button", async () => {
    const { m } = await things(BRIEF);
    for (const t of TITLES) expect(agendaButton(m, t, TITLES), `+ Agenda for ${t}`).toBeTruthy();
  });

  it("c11: '+ Agenda' on an item with 'za 12 dec' prefills title, type Uitje, the link in Notities and the date 2026-12-12; nothing is saved yet", async () => {
    const { m } = await openAgenda("Pannenkoekenboot");
    expect(valueOf(m, "Titel")).toContain("Pannenkoekenboot");
    expect(valueOf(m, "Titel")).not.toMatch(/https?:\/\//);
    expect(valueOf(m, "Soort")).toMatch(/uitje/i);
    expect(valueOf(m, "Notities")).toContain("https://pb.example.com/menu");
    expect(valueOf(m, "Datum")).toBe("2026-12-12");
    expect(writes(), "nothing saved before confirming").toHaveLength(0);
  });

  it("c11: an ISO date in the item (2026-12-20) fills the date", async () => {
    const { m } = await openAgenda("Museumdag Sample");
    expect(valueOf(m, "Datum")).toBe("2026-12-20");
    expect(valueOf(m, "Notities")).toContain("https://museum.example.org/visit");
    expect(valueOf(m, "Soort")).toMatch(/uitje/i);
  });

  it("c11: an item without a date leaves the date empty for Dan to choose", async () => {
    const { m } = await openAgenda("Dierentuin Zonderdatum");
    expect(valueOf(m, "Datum")).toBe("");
    expect(valueOf(m, "Notities")).toContain("https://zoo.example.com/t");
    expect(writes()).toHaveLength(0);
  });

  it("c11: an item without a link still opens the sheet with title and type; the notes carry no link", async () => {
    const { m } = await openAgenda("Bibliotheek Voorleesuur");
    expect(valueOf(m, "Titel")).toContain("Bibliotheek Voorleesuur");
    expect(valueOf(m, "Soort")).toMatch(/uitje/i);
    expect(valueOf(m, "Notities")).not.toMatch(/https?:\/\//);
  });
});

describe("HC-35 slice 3: confirm or cancel", () => {
  it("c12: confirming sends one create request with title, type uitje, the date and the link in the body", async () => {
    const { m } = await openAgenda("Pannenkoekenboot");
    await confirm(m);
    const w = writes();
    expect(w, "one create request").toHaveLength(1);
    expect(w[0]!.url).toMatch(/\/plan$/);
    expect(w[0]!.body.type).toBe("uitje");
    expect(w[0]!.body.date).toBe("2026-12-12");
    expect(String(w[0]!.body.title)).toContain("Pannenkoekenboot");
    expect(JSON.stringify(w[0]!.body)).toContain("https://pb.example.com/menu");
  });

  it("c12: the event the sheet sends is accepted by the real API and stores its title and link (the link travels with the event)", async () => {
    const { m, s } = await openAgenda("Pannenkoekenboot");
    await confirm(m);
    const w = calls.filter((c) => c.method !== "GET" && /\/plan$/.test(c.url));
    expect(w).toHaveLength(1);
    const res = await s.t.request("/api/app/plan", { method: "POST", headers: { cookie: s.cookie, origin: "http://localhost", "content-type": "application/json" }, body: JSON.stringify(w[0]!.body) });
    expect(res.status, await res.clone().text()).toBeLessThan(300);
    const stored = await s.dump();
    expect(stored).toContain("Pannenkoekenboot");
    expect(stored).toContain("https://pb.example.com/menu");
  });

  it("c12: cancelling (the close control of the sheet) creates nothing", async () => {
    const { m } = await openAgenda("Pannenkoekenboot");
    const x = m.buttons(dialog(m)!.kids).find((b) => b.props["aria-label"] === "Sluiten");
    expect(x, "close control").toBeTruthy();
    await m.click(x!);
    expect(dialog(m), "sheet closed").toBeUndefined();
    expect(writes()).toHaveLength(0);
  });
});
