// HC-47 (PRD parents-in-settings-and-holiday-kids, B1 = c11, B3 = c13): the Controleren Aanpassen dialog offers "Alle kinderen" for holiday and
// study_day items and not for other kinds; choosing it satisfies the kid requirement and sends edit.kidId null. Same Shell approach as
// mobile-ux-act-paths/controleren.ui.test.ts (fixtures, no browser).
import { afterEach, describe, expect, it, vi } from "vitest";
import { P1, fixtures, installEnv, loadAll, mountApp, gotoMeer, textOf, visibleName, writes, type Mount, type N } from "../mobile-ux-act-paths/helpers";

vi.mock("preact/hooks", async () => (await import("../mobile-ux-act-paths/helpers")).hooks);
vi.mock("../../../src/ui/api", async (orig) => ({ ...(await orig<any>()), usePoll: (await import("../mobile-ux-act-paths/helpers")).poll }));
afterEach(() => { vi.unstubAllGlobals(); });

function proposal(id: string, title: string, kind: string, needs: string | null, kidId: string | null) {
  return {
    id, reason: "low_confidence", reasonLabel: "Onzeker, graag controleren", confidence: 0.5, createdAt: "2026-11-24T10:00:00Z", targetType: "date", targetId: `t-${id}`,
    title, targetMissing: false, needs, proposed: { start: "2026-12-03", end: null, allDay: true, kind, kidId, visibility: "family", due: null }, sources: [], mail: null,
  };
}
async function open(kind: string, needs: string | null, kidId: string | null, title = "Voorstel X") {
  installEnv(P1); loadAll({ review: 1 });
  fixtures["/review"] = { items: [proposal("r1", title, kind, needs, kidId)] };
  const m = await mountApp(P1);
  await gotoMeer(m, /^Controleren/);
  const row = m.all((n) => n.tag === "li" && textOf(n).includes(title) && !m.all((k) => k.tag === "li", n.kids).length).pop()!;
  const btn = m.buttons(row.kids).find((b) => /^Aanpassen/.test(visibleName(b)));
  if (!btn) throw new Error("no Aanpassen button on the review row");
  await m.click(btn);
  const dlg = m.all((n) => n.props.role === "dialog")[0];
  if (!dlg) throw new Error("Aanpassen opened no dialog");
  return { m, dlg };
}
const kidSelect = (m: Mount, dlg: N) => m.all((n) => n.tag === "select" && m.flat(n.kids).some((o) => o.tag === "option" && /Loui/.test(textOf(o))), dlg.kids)[0];
const options = (m: Mount, sel: N) => m.flat(sel.kids).filter((o) => o.tag === "option");
const ALLE = /^Alle kinderen$/;

describe("HC-47 the kid picker", () => {
  for (const kind of ["holiday", "study_day"]) {
    it(`c11: B1 a ${kind} item offers "Alle kinderen" plus each kid`, async () => {
      const { m, dlg } = await open(kind, "kid", null);
      const sel = kidSelect(m, dlg);
      expect(sel, "kid select").toBeTruthy();
      const names = options(m, sel!).map((o) => visibleName(o));
      expect(names.filter((x) => ALLE.test(x)), "one Alle kinderen").toHaveLength(1);
      expect(names).toContain("Loui");
      expect(names).toContain("Edial");
    });
  }

  it("c11: B1 other kinds (event, test, deadline, birthday) keep the single-kid picker without \"Alle kinderen\" (control: a holiday offers it)", async () => {
    const control = await open("holiday", "kid", null);
    expect(options(control.m, kidSelect(control.m, control.dlg)!).some((o) => ALLE.test(visibleName(o))), "control: holiday offers it").toBe(true);
    for (const kind of ["event", "test", "deadline", "birthday"]) {
      const { m, dlg } = await open(kind, null, "loui");
      const sel = kidSelect(m, dlg);
      expect(sel, `${kind}: kid select`).toBeTruthy();
      const names = options(m, sel!).map((o) => visibleName(o));
      expect(names, kind).toContain("Loui");
      expect(names, kind).toContain("Edial");
      expect(names.some((x) => /alle kinderen/i.test(x)), `${kind}: no Alle kinderen`).toBe(false);
    }
  });
});

describe("HC-47 choosing Alle kinderen", () => {
  const messages = (m: Mount, _dlg: N) => { const d = m.all((n) => n.props.role === "dialog")[0]; return d ? m.all((n) => n.kids.every((k) => typeof k === "string") && /kind/i.test(textOf(n)) && /verplicht/i.test(textOf(n)), d.kids) : []; };

  it("c13: B3 a holiday needing a kid: with Alle kinderen chosen there is no 'kind is verplicht' error and the accept sends kidId null", async () => {
    const { m, dlg } = await open("holiday", "kid", null);
    const sel = kidSelect(m, dlg)!;
    const alle = options(m, sel).find((o) => ALLE.test(visibleName(o)));
    expect(alle, "Alle kinderen option").toBeTruthy();
    await m.fire(sel, "onChange", { value: alle!.props.value });
    await m.fire(m.all((n) => n.tag === "form", dlg.kids)[0]!, "onSubmit");
    expect(messages(m, dlg), "no kid error").toHaveLength(0);
    const post = writes().find((c) => /\/review\/r1\/accept/.test(c.url));
    expect(post, "accept request").toBeTruthy();
    expect(post!.body?.edit, "edit sent").toBeTruthy();
    expect(post!.body.edit.kidId).toBeNull();
  });

  it("c13: B3 with nothing chosen the 'kind is verplicht' error still appears and nothing is accepted", async () => {
    const { m, dlg } = await open("holiday", "kid", null);
    await m.fire(m.all((n) => n.tag === "form", dlg.kids)[0]!, "onSubmit");
    expect(messages(m, dlg), "kid error shown").not.toHaveLength(0);
    expect(writes().find((c) => /\/review\/r1\/accept/.test(c.url))).toBeFalsy();
    // control: the option exists, so the error is about the empty choice (this also fails before the feature)
    const sel = kidSelect(m, dlg)!;
    expect(options(m, sel).some((o) => ALLE.test(visibleName(o)))).toBe(true);
  });
});

describe("HC-47 B2 as far as the UI reaches", () => {
  for (const kind of ["holiday", "study_day"]) {
    it(`c12: B2 accepting a ${kind} item with Alle kinderen sends kidId null (the Date then saves with kid_id null; the server half already holds and is not locked, see questions)`, async () => {
      const { m, dlg } = await open(kind, null, "loui");
      const sel = kidSelect(m, dlg)!;
      const alle = options(m, sel).find((o) => ALLE.test(visibleName(o)));
      expect(alle, "Alle kinderen option").toBeTruthy();
      await m.fire(sel, "onChange", { value: alle!.props.value });
      await m.fire(m.all((n) => n.tag === "form", dlg.kids)[0]!, "onSubmit");
      const post = writes().find((c) => /\/review\/r1\/accept/.test(c.url));
      expect(post, "accept request").toBeTruthy();
      expect(post!.body.edit.kidId, "JSON null = all kids").toBeNull();
    });
  }
});
