// HC-29 acceptance (PRD quick-plan-modal). Public entry point: the signed-in Shell (src/ui/App.tsx) with the plan UI contribution
// registered (src/features/plan/ui `ui`), opened through the "+ Plan" button, rendered by the shared stateful test renderer.
// Fields are located by their visible label text (Titel, Datum, Tijd, Tot en met, Soort, Voor wie, Agenda, Project), the smart bar by its
// placeholder. Esc (a document listener inside an effect) is not reachable with this renderer: manual / see manifest questions.
// Date is frozen at Wednesday 2026-11-25 09:00 Amsterdam by stubFetch.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { h } from "preact";
import { calls, fixtures, Mount, squash, stubFetch, textOf, writes, type N } from "../ipad-kanban-layout/harness";
import { load } from "../ipad-kanban-layout/data";

vi.mock("preact/hooks", async () => (await import("../ipad-kanban-layout/harness")).hooksMock);
vi.mock("../../../src/ui/api", async (orig) => ({ ...(await orig<any>()), usePoll: (await import("../ipad-kanban-layout/harness")).pollMock }));

const OPTIONS = {
  me: "Dan", today: "2026-11-25",
  kids: [{ id: "loui", name: "Loui" }, { id: "edial", name: "Edial" }],
  projects: [{ id: "p1", name: "Kamp" }],
  types: [
    { id: "toets", label: "Toets", level: "cockpit" }, { id: "verjaardag", label: "Verjaardag", level: "family" },
    { id: "studiedag", label: "Studiedag", level: "family" }, { id: "anders", label: "Anders", level: "cockpit" },
  ],
};

type Reply = { status?: number; body?: unknown; reject?: boolean };
function withFetch(planPost: Reply = { status: 201, body: { dateId: "d1", cardIds: [] } }) {
  stubFetch();
  vi.stubGlobal("fetch", async (url: string, init?: any) => {
    const method = init?.method ?? "GET";
    calls.push({ method, url: String(url), body: init?.body ? JSON.parse(init.body) : undefined });
    if (method !== "GET" && String(url).includes("/plan")) {
      if (planPost.reject) throw new TypeError("network down");
      const status = planPost.status ?? 200;
      return { ok: status < 400, status, json: async () => planPost.body ?? {} };
    }
    if (String(url).includes("/plan/template")) return { ok: true, status: 200, json: async () => ({ cards: [] }) };
    return { ok: true, status: 200, json: async () => ({}) };
  });
}

async function openModal(m?: Mount) {
  const { Shell } = await import("../../../src/ui/App");
  const { buildRegistry } = await import("../../../src/ui/registry");
  const { ui } = await import("../../../src/features/plan/ui");
  const mount = m ?? new Mount(h(Shell as any, { me: "Dan", registry: buildRegistry({ plan: ui } as any), layout: "laptop", onUnauthorized: () => undefined, onLogout: () => undefined }));
  await mount.click(mount.button("+ Plan")!);
  return mount;
}
const dialog = (m: Mount): N | undefined => m.all((n) => n.props.role === "dialog" && n.props["aria-label"] === "Plan")[0];
const isHiddenNode = (n: N) => {
  const p = n.props, s = p.style;
  const st = typeof s === "string" ? s : s && typeof s === "object" ? JSON.stringify(s) : "";
  return (p.hidden !== undefined && p.hidden !== false && p.hidden !== "false") || /display\s*"?:\s*"?none/.test(st);
};
/** Flat list of the nodes in the dialog that are not hidden themselves nor inside a hidden node. */
function visible(m: Mount): N[] {
  const d = dialog(m);
  if (!d) return [];
  const out: N[] = [];
  const walk = (n: N) => { if (isHiddenNode(n)) return; out.push(n); for (const k of n.kids) if (typeof k !== "string") walk(k); };
  walk(d);
  return out;
}
const labelNode = (m: Mount, name: string, vis = true): N | undefined => {
  const re = new RegExp(`^${name}(\\b|\\s|$)`);
  const pool = vis ? visible(m) : m.flat(dialog(m)?.kids ?? []);
  return pool.find((n) => n.tag === "label" && re.test(squash(textOf(n))));
};
const CONTROL = new Set(["input", "select", "textarea"]);
function control(m: Mount, name: string, vis = true): N | undefined {
  const l = labelNode(m, name, vis);
  if (!l) return undefined;
  const inner = m.flat(l.kids).find((n) => CONTROL.has(n.tag));
  if (inner) return inner;
  const id = l.props.htmlFor ?? l.props.for;
  return m.flat().find((n) => CONTROL.has(n.tag) && id && n.props.id === id);
}
const selectedText = (m: Mount, sel: N) => {
  const o = m.all((n) => n.tag === "option", sel.kids).find((x) => String(x.props.value) === String(sel.props.value));
  return o ? squash(textOf(o)) : "";
};
const valueOf = (m: Mount, name: string): string => {
  const c = control(m, name, false)!;
  expect(c, `control for ${name}`).toBeTruthy();
  return c.tag === "select" ? selectedText(m, c) : String(c.props.value ?? "");
};
async function setField(m: Mount, name: string, value: string) {
  const c = control(m, name, false)!;
  expect(c, `control for ${name}`).toBeTruthy();
  await m.fire(c, c.props.onInput ? "onInput" : "onChange", { value });
}
const smartBar = (m: Mount) => m.all((n) => n.tag === "input" && /^Typ bijv\./.test(String(n.props.placeholder ?? "")), dialog(m)?.kids)[0]!;
async function smart(m: Mount, text: string) {
  const b = smartBar(m);
  expect(b, "smart input bar with placeholder 'Typ bijv. ...'").toBeTruthy();
  await m.fire(b, b.props.onInput ? "onInput" : "onChange", { value: text });
}
async function save(m: Mount) {
  const btn = m.button("Opslaan", dialog(m)?.kids)!;
  expect(btn, "Opslaan button").toBeTruthy();
  const form = m.all((n) => n.tag === "form", dialog(m)?.kids)[0];
  if (btn.props.onClick) await m.click(btn);
  else await m.fire(form!, "onSubmit");
}
async function openMore(m: Mount) {
  const t = m.button("Meer opties", dialog(m)?.kids)!;
  expect(t, "Meer opties toggle").toBeTruthy();
  if (String(t.props["aria-expanded"]) !== "true") await m.click(t);
}
const helperOf = (m: Mount, c: N): string => {
  const id = c.props["aria-describedby"];
  if (!id) return "";
  const el = m.flat().find((n) => n.props.id === String(id).split(/\s+/)[0]);
  return el ? squash(textOf(el)) : "";
};
const GENERIC = /Opslaan is niet gelukt|Controleer titel, datum en kind/;

beforeEach(() => { load(); withFetch(); fixtures["/plan/options"] = OPTIONS; });
afterEach(() => { vi.unstubAllGlobals(); });

describe("HC-29 quick plan modal: layout", () => {
  it("c1: only Titel, Datum, Voor wie, Soort are visible; Tot en met, Tijd, Agenda, Project appear after toggling Meer opties (aria-expanded flips)", async () => {
    const m = await openModal();
    expect(dialog(m)).toBeTruthy();
    for (const n of ["Titel", "Datum", "Voor wie", "Soort"]) expect(labelNode(m, n), `${n} visible`).toBeTruthy();
    for (const n of ["Tot en met", "Tijd", "Agenda", "Project"]) expect(labelNode(m, n), `${n} hidden`).toBeUndefined();
    const toggle = m.button("Meer opties", dialog(m)?.kids)!;
    expect(toggle).toBeTruthy();
    expect(String(toggle.props["aria-expanded"])).toBe("false");
    await m.click(toggle);
    expect(String(m.button("Meer opties", dialog(m)?.kids)!.props["aria-expanded"])).toBe("true");
    for (const n of ["Tot en met", "Tijd", "Agenda", "Project"]) expect(labelNode(m, n), `${n} visible after toggle`).toBeTruthy();
    await m.click(m.button("Meer opties", dialog(m)?.kids)!);
    expect(String(m.button("Meer opties", dialog(m)?.kids)!.props["aria-expanded"])).toBe("false");
  });

  it("c2: labels precede their inputs; Datum+Tijd and Soort+Voor wie each share a grid row; Opslaan primary; no text button Sluiten and no Annuleren; the x (aria-label Sluiten) is the single close control", async () => {
    const m = await openModal();
    await openMore(m);
    for (const n of ["Titel", "Datum", "Tijd", "Soort", "Voor wie"]) {
      const l = labelNode(m, n)!, c = control(m, n)!;
      expect(l && c, `${n} label and control`).toBeTruthy();
      const flat = m.flat(dialog(m)!.kids);
      expect(flat.indexOf(l), `${n}: label before its input`).toBeLessThan(flat.indexOf(c));
    }
    const lca = (a: string, b: string): N => {
      const A = labelNode(m, a)!, B = labelNode(m, b)!;
      const holders = m.all((n) => m.flat(n.kids).includes(A) && m.flat(n.kids).includes(B), dialog(m)!.kids);
      return holders[holders.length - 1]!;
    };
    for (const [a, b] of [["Datum", "Tijd"], ["Soort", "Voor wie"]]) {
      const row = lca(a, b);
      expect(row, `${a}+${b} share a row element`).toBeTruthy();
      expect(m.flat(row.kids).includes(labelNode(m, "Titel")!), `${a}+${b} row is tighter than the whole form`).toBe(false);
      const sig = `${String(row.props.class ?? row.props.className ?? "")} ${JSON.stringify(row.props.style ?? "")}`;
      expect(sig, `${a}+${b} row is a grid`).toMatch(/grid|row/i);
    }
    const ok = m.button("Opslaan", dialog(m)!.kids)!;
    expect(String(ok.props.class ?? ok.props.className)).toMatch(/primary/);
    expect(m.button("Annuleren", dialog(m)!.kids), "no Annuleren button: the x is the single close control").toBeUndefined();
    expect(m.buttons(dialog(m)!.kids).filter((b) => squash(textOf(b)) === "Sluiten"), "no bottom Sluiten text button").toHaveLength(0);
    const xs = m.buttons(dialog(m)!.kids).filter((b) => b.props["aria-label"] === "Sluiten");
    expect(xs).toHaveLength(1);
  });

  it("c3: the x button closes the modal without saving (also after typing)", async () => {
    let m = await openModal();
    await m.click(m.buttons(dialog(m)!.kids).find((b) => b.props["aria-label"] === "Sluiten")!);
    expect(dialog(m)).toBeUndefined();
    expect(writes()).toHaveLength(0);
    m = await openModal(m);
    expect(dialog(m)).toBeTruthy();
    await setField(m, "Titel", "Niet opslaan");
    await m.click(m.buttons(dialog(m)!.kids).find((b) => b.props["aria-label"] === "Sluiten")!);
    expect(dialog(m)).toBeUndefined();
    expect(writes()).toHaveLength(0);
  });

  it("c12: no 'Claude-ronde' text and no save-as-concept button in the modal", async () => {
    const m = await openModal();
    await openMore(m);
    expect(m.text(dialog(m)!.kids)).not.toMatch(/Claude-ronde/i);
    expect(m.buttons(dialog(m)!.kids).filter((b) => /concept/i.test(squash(textOf(b))))).toHaveLength(0);
  });

  it("c7: the smart bar exists with the specified placeholder", async () => {
    const m = await openModal();
    expect(smartBar(m).props.placeholder).toBe("Typ bijv. 'Zaterdag 14:00 naar oma' om automatisch in te vullen");
  });
});

describe("HC-29 quick plan modal: inline validation", () => {
  it("c4: empty Titel + Opslaan -> Titel aria-invalid, aria-describedby helper with text, no generic banner, no request", async () => {
    const m = await openModal();
    await save(m);
    const t = control(m, "Titel")!;
    expect(String(t.props["aria-invalid"])).toBe("true");
    expect(helperOf(m, t).length, "helper text linked via aria-describedby").toBeGreaterThan(3);
    expect(m.text(dialog(m)!.kids)).not.toMatch(GENERIC);
    expect(writes()).toHaveLength(0);
  });

  it("c4: the helper clears when the field is edited", async () => {
    const m = await openModal();
    await save(m);
    await setField(m, "Titel", "Zwemles");
    const t = control(m, "Titel")!;
    expect(String(t.props["aria-invalid"] ?? "false")).not.toBe("true");
  });

  it("c5: no Voor wie chosen -> error mentions 'Voor wie' and not 'kind'; no request", async () => {
    const m = await openModal();
    await setField(m, "Titel", "Zwemles");
    await setField(m, "Voor wie", "");
    await save(m);
    const v = control(m, "Voor wie")!;
    expect(String(v.props["aria-invalid"])).toBe("true");
    const msg = helperOf(m, v);
    expect(msg).toContain("Voor wie");
    expect(msg).not.toMatch(/kind/i);
    expect(writes()).toHaveLength(0);
  });

  it("c6: a 400 with a field error shows the message under that field (no generic banner), values kept", async () => {
    withFetch({ status: 400, body: { error: "invalid", message: "date: Ongeldige datum" } });
    const m = await openModal();
    await setField(m, "Titel", "Zwemles");
    await save(m);
    expect(writes().length).toBeGreaterThan(0);
    const d = control(m, "Datum")!;
    expect(String(d.props["aria-invalid"])).toBe("true");
    expect(helperOf(m, d).length).toBeGreaterThan(3);
    expect(m.text(dialog(m)!.kids)).not.toMatch(GENERIC);
    expect(valueOf(m, "Titel")).toBe("Zwemles");
  });

  for (const [name, reply] of [["500", { status: 500, body: {} }], ["network failure", { reject: true }]] as [string, Reply][]) {
    it(`c6: ${name} -> one short message next to the buttons, values kept, modal stays open`, async () => {
      withFetch(reply);
      const m = await openModal();
      await setField(m, "Titel", "Zwemles");
      await save(m);
      expect(writes().length).toBeGreaterThan(0);
      expect(dialog(m)).toBeTruthy();
      expect(valueOf(m, "Titel")).toBe("Zwemles");
      const ok = m.button("Opslaan", dialog(m)!.kids)!;
      const holders = m.all((n) => m.flat(n.kids).includes(ok), dialog(m)!.kids);
      const bar = holders[holders.length - 1]!;
      const extra = squash(textOf(bar.kids).replace(/Opslaan|Annuleren|Sluiten/g, " "));
      expect(extra.length, "message in the button row").toBeGreaterThan(3);
      expect(extra).not.toMatch(GENERIC);
      expect(m.all((n) => String(n.props["aria-invalid"]) === "true", dialog(m)!.kids)).toHaveLength(0);
    });
  }
});

describe("HC-29 quick plan modal: local Dutch parser through the smart bar (today = Wed 2026-11-25 09:00)", () => {
  it("c7: 'morgen 14:00 Loui toets' fills Datum, Tijd, Voor wie, Soort; Titel has none of the recognised tokens; Tijd is auto-opened", async () => {
    const m = await openModal();
    await smart(m, "morgen 14:00 Loui toets");
    expect(labelNode(m, "Tijd"), "Tijd visible without toggling").toBeTruthy();
    expect(valueOf(m, "Datum")).toBe("2026-11-26");
    expect(valueOf(m, "Tijd")).toBe("14:00");
    expect(valueOf(m, "Voor wie")).toMatch(/Loui/);
    expect(valueOf(m, "Soort")).toMatch(/toets/i);
    expect(valueOf(m, "Titel")).not.toMatch(/morgen|14:00|Loui|toets/i);
  });

  it("c7: 'Zaterdag 14:00 naar oma' -> Saturday 2026-11-28 at 14:00, remainder stays as Titel", async () => {
    const m = await openModal();
    await smart(m, "Zaterdag 14:00 naar oma");
    expect(valueOf(m, "Datum")).toBe("2026-11-28");
    expect(valueOf(m, "Tijd")).toBe("14:00");
    expect(valueOf(m, "Titel")).toContain("oma");
    expect(valueOf(m, "Titel")).not.toMatch(/zaterdag|14:00/i);
  });

  const dates: [string, string][] = [
    ["overmorgen", "2026-11-27"], ["5 dec", "2026-12-05"], ["5 december", "2026-12-05"], ["05-12", "2026-12-05"], ["5/12", "2026-12-05"],
    ["volgende week dinsdag", "2026-12-01"], ["volgende week", "2026-11-30"],
  ];
  for (const [input, date] of dates) {
    it(`c8: '${input}' -> Datum ${date}`, async () => {
      const m = await openModal();
      await smart(m, input);
      expect(valueOf(m, "Datum")).toBe(date);
    });
  }
  const times: [string, string][] = [["half 3", "14:30"], ["14u", "14:00"], ["14.00", "14:00"], ["14u30", "14:30"], ["14:00", "14:00"]];
  for (const [input, time] of times) {
    it(`c8: '${input}' -> Tijd ${time}`, async () => {
      const m = await openModal();
      await smart(m, input);
      expect(valueOf(m, "Tijd")).toBe(time);
    });
  }

  it("c8: 'half 8' (hour 7-11, ambiguous) is not auto-assumed to pm: Tijd stays empty (decided default: left unparsed)", async () => {
    const m = await openModal();
    await smart(m, "half 8");
    await openMore(m);
    expect(valueOf(m, "Tijd")).toBe("");
  });

  it("c8: kid name Edial sets Voor wie; verjaardag and studiedag set Soort", async () => {
    let m = await openModal();
    await smart(m, "Edial");
    expect(valueOf(m, "Voor wie")).toMatch(/Edial/);
    await smart(m, "verjaardag");
    expect(valueOf(m, "Soort")).toMatch(/verjaardag/i);
    await smart(m, "studiedag");
    expect(valueOf(m, "Soort")).toMatch(/studiedag/i);
  });

  it("c9: 'iets met oma' -> Titel 'iets met oma', no other field changes", async () => {
    const m = await openModal();
    await openMore(m);
    const names = ["Datum", "Tijd", "Voor wie", "Soort", "Tot en met"];
    const before = names.map((n) => valueOf(m, n));
    await smart(m, "iets met oma");
    expect(valueOf(m, "Titel")).toBe("iets met oma");
    expect(names.map((n) => valueOf(m, n))).toEqual(before);
  });

  it("c10: a Datum set by hand is not overwritten by later smart input; a hand-edited Titel is not either", async () => {
    const m = await openModal();
    await setField(m, "Datum", "2026-12-15");
    await smart(m, "morgen");
    expect(valueOf(m, "Datum")).toBe("2026-12-15");
    await setField(m, "Titel", "Mijn eigen titel");
    await smart(m, "morgen iets met oma");
    expect(valueOf(m, "Titel")).toBe("Mijn eigen titel");
    expect(valueOf(m, "Datum")).toBe("2026-12-15");
  });

  it("c11: auto-filled fields send no create request until Opslaan; Opslaan then sends the filled values", async () => {
    const m = await openModal();
    await smart(m, "morgen 14:00 Loui toets Rekenen");
    expect(writes()).toHaveLength(0);
    await save(m);
    const w = writes();
    expect(w).toHaveLength(1);
    expect(w[0]!.url).toMatch(/\/plan$/);
    expect(w[0]!.body.date).toBe("2026-11-26");
    expect(w[0]!.body.time).toBe("14:00");
    expect(w[0]!.body.type).toBe("toets");
    expect(w[0]!.body.title).toMatch(/Rekenen/);
  });
});
