// HC-32 slice 2 (PRD mobile-ux-act-paths, criteria 6-12): phone forms. Through the Shell with fixtures; styling is read from the shipped
// stylesheets with the cascade engine in helpers.ts (no browser). Forms covered: + Plan, Controleren edit, Week van Loui (week picker),
// Meer -> Automatisering (run row) and Meer -> Schema (HC-28 form). Approximated: label-above-field and full width (resolved display /
// flex-direction / width), tap area and font size (resolved min-height, height, padding, font-size), run row look. Not reachable: real
// Tab order and focus trap (only the aria-modal contract is checked), focus return is checked against a recorded .focus() call.
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  LONG_PREP, P1, P2, computed, doc, fontPx, gotoMeer, gotoTab, installEnv, loadAll, mountApp, ownLine, pathTo, pressKey, route, styleOf, tapArea, textOf, typeInto, visibleName, wait,
  type Mount, type N, type VP,
} from "./helpers";

vi.mock("preact/hooks", async () => (await import("./helpers")).hooks);
vi.mock("../../../src/ui/api", async (orig) => ({ ...(await orig<any>()), usePoll: (await import("./helpers")).poll }));

afterEach(() => { vi.unstubAllGlobals(); });

interface Form { name: string; m: Mount; root: N }
const dialog = (m: Mount, label?: string) => m.all((n) => n.props.role === "dialog" && (label === undefined || n.props["aria-label"] === label))[0];
const mainOf = (m: Mount) => m.all((n) => n.tag === "main")[0]!;

async function openPlan(vp: VP): Promise<Form> {
  installEnv(vp); loadAll();
  const m = await mountApp(vp);
  await m.click(m.button("+ Plan")!);
  return { name: "+ Plan", m, root: dialog(m, "Plan")! };
}
async function openReviewEdit(vp: VP): Promise<Form> {
  installEnv(vp); loadAll({ review: 1 });
  const m = await mountApp(vp);
  await gotoMeer(m, /^Controleren/);
  const edit = m.button(/^Aanpassen/);
  if (edit) await m.click(edit);
  return { name: "Controleren edit", m, root: dialog(m) ?? mainOf(m) };
}
async function openWeek(vp: VP): Promise<Form> {
  installEnv(vp); loadAll();
  const m = await mountApp(vp);
  await gotoMeer(m, /^Week van Loui/);
  return { name: "Week van Loui", m, root: mainOf(m) };
}
async function openAutomatisering(vp: VP): Promise<Form> {
  installEnv(vp); loadAll();
  const m = await mountApp(vp);
  await gotoMeer(m, /^Automatisering/);
  return { name: "Automatisering", m, root: mainOf(m) };
}
async function openSchema(vp: VP): Promise<Form> {
  installEnv(vp); loadAll();
  const m = await mountApp(vp);
  await gotoTab(m, "Schema"); // HC-35 c6: Schema is a top tab now, no longer a Meer section
  const add = m.buttons().find((b) => /afspraak|nieuw|toevoegen/i.test(visibleName(b)) && !/‹/.test(visibleName(b)));
  if (add) await m.click(add);
  return { name: "Schema", m, root: mainOf(m) };
}
const OPENERS = [openPlan, openReviewEdit, openWeek, openAutomatisering, openSchema];

const inSubbar = (m: Mount, n: N) => pathTo(m, n).some((a) => a.props["data-slot"] === "subbar");
const CONTROL_TAGS = new Set(["input", "select", "textarea", "button"]);
/** Form controls of a form (anchors and the sub-bar "‹ Meer" are out of scope: they are covered by slice 8). */
function controls(f: Form): N[] {
  return f.m.all((n) => CONTROL_TAGS.has(n.tag) && n.props.type !== "hidden" && !inSubbar(f.m, n), f.root.kids);
}
const fieldTags = new Set(["input", "select", "textarea"]);
const isBoxy = (n: N) => n.tag === "input" && ["checkbox", "radio"].includes(String(n.props.type));

describe("HC-32 slice 2: shared form look", () => {
  it("c6: each label sits above its own full-width field, no label shares a line with another field (360px)", async () => {
    let checked = 0;
    for (const open of OPENERS) {
      const f = await open(P1);
      const labels = f.m.all((n) => n.tag === "label", f.root.kids);
      for (const label of labels) {
        const own = f.m.all((n) => fieldTags.has(n.tag) && !isBoxy(n), label.kids);
        if (!own.length) continue;
        const where = `${f.name}: label "${visibleName(label).slice(0, 40)}"`;
        expect(own, `${where} wraps exactly one field`).toHaveLength(1);
        const control = own[0]!;
        const lst = styleOf(f.m, label, P1.w); const cst = styleOf(f.m, control, P1.w);
        const column = /flex|grid/.test(lst.display ?? "") && (lst.display === "grid" || /column/.test(lst["flex-direction"] ?? ""));
        let above = column;
        if (!above) { // block wrapper: needs the label text in its own block element and a block-level field
          const textEl = f.m.all((n) => n !== control && !f.m.flat(n.kids).includes(control) && visibleName(n).length > 0 && n.tag !== "option", label.kids)[0];
          const textBlock = textEl && /block|flex|grid/.test(styleOf(f.m, textEl, P1.w).display ?? "");
          above = !!textBlock && /block|flex|grid/.test(cst.display ?? "") && lst.display !== "inline" && lst.display !== "inline-block";
        }
        expect(above, `${where} sits above its field (wrapper display ${lst.display ?? "inline"}, direction ${lst["flex-direction"] ?? "-"})`).toBe(true);
        const full = cst.width === "100%" || (column && (lst["align-items"] === undefined || lst["align-items"] === "stretch") && cst["align-self"] === undefined) || lst.display === "grid";
        expect(full, `${where}: field is full width (width ${cst.width ?? "auto"})`).toBe(true);
        expect(ownLine(f.m, label, P1.w), `${where} has its own line (not beside another field)`).toBe(true);
        checked++;
      }
    }
    expect(checked, "labelled fields were found in the forms").toBeGreaterThan(8);
  });

  for (const vp of [P1, P2]) {
    it(`c7: every input, select and button of the forms has a tap area of at least 44px height (${vp.w}px)`, async () => {
      for (const open of OPENERS) {
        const f = await open(vp);
        const cs = controls(f);
        expect(cs.length, `${f.name}: controls found`).toBeGreaterThan(0);
        for (const c of cs) {
          let h = tapArea(f.m, c, vp.w).height;
          if (isBoxy(c)) { // a checkbox inside a label is tapped through the label
            const lab = pathTo(f.m, c).filter((a) => a.tag === "label").pop();
            if (lab) h = Math.max(h, tapArea(f.m, lab, vp.w).height);
          }
          expect(h, `${f.name}: <${c.tag}> "${visibleName(c).slice(0, 30) || c.props["aria-label"] || c.props.type || ""}"`).toBeGreaterThanOrEqual(44);
        }
      }
    });
  }

  it("c8: every input and select of the forms has a computed font size of at least 16px (360px)", async () => {
    for (const open of OPENERS) {
      const f = await open(P1);
      for (const c of controls(f).filter((n) => fieldTags.has(n.tag) && !isBoxy(n))) {
        expect(fontPx(f.m, c, P1.w), `${f.name}: <${c.tag}> ${c.props["aria-label"] ?? c.props.type ?? ""}`).toBeGreaterThanOrEqual(16);
      }
    }
  });

  it("c9: + Plan has exactly one primary action 'Opslaan', visually distinct, and exactly one way to cancel (no extra 'Sluiten')", async () => {
    const f = await openPlan(P1);
    const btns = f.m.buttons(f.root.kids);
    const save = btns.filter((b) => /^Opslaan$/.test(visibleName(b)));
    expect(save, "one Opslaan").toHaveLength(1);
    const dismiss = btns.filter((b) => /^(Annuleren|Annuleer|Sluiten|Sluit|✕|×)$/.test(visibleName(b)) || /sluit|annuleer/i.test(String(b.props["aria-label"] ?? "")));
    expect(dismiss.map(visibleName), "exactly one cancel/close control").toHaveLength(1);
    expect(dismiss.map(visibleName)).not.toContain("Sluiten");
    const a = styleOf(f.m, save[0]!, P1.w); const b = styleOf(f.m, dismiss[0]!, P1.w);
    const sig = (s: Record<string, string>) => [s["background-color"] ?? s.background ?? "", s.color ?? "", s["font-weight"] ?? "", s["border-color"] ?? ""].join("|");
    expect(sig(a), "Opslaan looks different from the cancel control").not.toBe(sig(b));
    expect(a["background-color"] ?? a.background, "Opslaan has its own fill").toBeTruthy();
  });

  it("c10: with soort Verjaardag each prep task title in Voorbereiding is fully readable (wraps or scrolls inside its field) (360px)", async () => {
    const f = await openPlan(P1);
    const soort = f.m.all((n) => n.tag === "select" && f.m.flat(n.kids).some((o) => o.tag === "option" && /Verjaardag/.test(textOf(o))), f.root.kids)[0]!;
    expect(soort, "Soort select with Verjaardag").toBeTruthy();
    await f.m.fire(soort, "onChange", { value: "verjaardag" });
    await wait(f.m, 0);
    const root = dialog(f.m, "Plan")!;
    expect(textOf(root), "Voorbereiding block").toContain("Voorbereiding");
    const fields = f.m.all((n) => (n.tag === "input" || n.tag === "textarea") && (n.props.value === LONG_PREP || textOf(n) === LONG_PREP), root.kids);
    expect(fields, "the long prep title is shown in an editable field").toHaveLength(1);
    const field = fields[0]!;
    const st = styleOf(f.m, field, P1.w);
    const wraps = field.tag === "textarea" && !/nowrap|pre\b/.test(st["white-space"] ?? "");
    // a single-line input cuts the text off; accept it only when the full title is also shown as plain text in the same row
    const row = pathTo(f.m, field).slice(-4, -1).reverse().find((a) => !["input", "textarea"].includes(a.tag) && textOf(a).includes(LONG_PREP));
    const plain = !!row && f.m.all((n) => !fieldTags.has(n.tag) && n.kids.some((k) => typeof k === "string" && k.includes(LONG_PREP)), row.kids).length > 0;
    expect(wraps || plain, "textarea (wraps) or the whole title as readable text").toBe(true);
  });

  it("c11: Automatisering run row is a normal list row when closed and shows a readable report when opened (360px)", async () => {
    const f = await openAutomatisering(P1);
    const rowBtn = f.m.all((n) => n.tag === "button" && n.props["aria-expanded"] !== undefined, f.root.kids)[0]!;
    expect(rowBtn, "run row control").toBeTruthy();
    const st = styleOf(f.m, rowBtn, P1.w);
    expect(tapArea(f.m, rowBtn, P1.w).height, "closed row is tall enough to tap").toBeGreaterThanOrEqual(44);
    expect(st["background-color"] ?? st.background, "row button has no default button chrome (background)").toBeTruthy();
    expect(st.border ?? st["border-width"] ?? st["border-style"] ?? st["border-top-width"], "row button has no default button chrome (border)").toBeTruthy();
    const grows = Number(st["flex-grow"] ?? 0) >= 1 || st.width === "100%";
    expect(grows, "the row button spans the row").toBe(true);

    await f.m.click(rowBtn);
    const report = f.m.all((n) => n.tag === "dl", f.root.kids)[0];
    expect(report, "opened report").toBeTruthy();
    expect(textOf(report!)).toContain("Gelezen");
    expect(ownLine(f.m, report!, P1.w), "report has its own line under the row, not beside the title").toBe(true);
    for (const n of f.m.flat(report!.kids)) {
      const s = styleOf(f.m, n, P1.w);
      expect(["absolute", "fixed"], `<${n.tag}> is not taken out of the flow`).not.toContain(s.position);
      expect(s["white-space"], `<${n.tag}> may wrap`).not.toBe("nowrap");
    }
  });
});

// ---- c12 sheets ---------------------------------------------------------------------------------------------------------------------
function opener(label: string) {
  const el: any = { label, calls: 0, focus() { el.calls++; doc.activeElement = el; } };
  doc.activeElement = el;
  return el;
}

describe("HC-32 slice 2: sheets", () => {
  it("c12: + Plan is a modal dialog, Escape closes it and focus returns to the control that opened it", async () => {
    installEnv(P1); loadAll();
    const m = await mountApp(P1);
    const open = opener("+ Plan");
    await m.click(m.button("+ Plan")!);
    const dlg = dialog(m, "Plan")!;
    expect(dlg, "Plan dialog").toBeTruthy();
    expect(String(dlg.props["aria-modal"]), "dialog is modal (background inert for assistive tech)").toBe("true");
    await pressKey(m, "Escape", pathTo(m, m.all((n) => n.tag === "input", dlg.kids)[0] ?? dlg));
    expect(dialog(m, "Plan"), "closed by Escape").toBeUndefined();
    expect(open.calls, "focus() was returned to the opener").toBeGreaterThanOrEqual(1);
  });

  it("c12: Controleren edit is a sheet too: Escape closes it and focus returns to 'Aanpassen'", async () => {
    installEnv(P1); loadAll({ review: 1 });
    const m = await mountApp(P1);
    await gotoMeer(m, /^Controleren/);
    const open = opener("Aanpassen");
    await m.click(m.button(/^Aanpassen/)!);
    const dlg = dialog(m);
    expect(dlg, "edit opens as a dialog").toBeTruthy();
    expect(String(dlg!.props["aria-modal"])).toBe("true");
    await pressKey(m, "Escape", pathTo(m, dlg!));
    expect(dialog(m), "closed by Escape").toBeUndefined();
    expect(open.calls).toBeGreaterThanOrEqual(1);
  });
  void typeInto; void route; void computed; void gotoTab;
});
