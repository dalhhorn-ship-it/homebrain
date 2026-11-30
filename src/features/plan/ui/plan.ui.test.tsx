// Smoke test without a DOM: hooks stubbed to initial values, vnode tree walked to text.
import { describe, expect, it, vi } from "vitest";
import type { VNode } from "preact";

vi.mock("preact/hooks", () => ({
  useState: (init: unknown) => [typeof init === "function" ? (init as () => unknown)() : init, () => undefined],
  useEffect: () => undefined,
  useRef: (v: unknown) => ({ current: v }),
  useCallback: (f: unknown) => f,
}));

import { buildRegistry } from "../../../ui/registry";
import { ConceptForm, DraftsView, plannedMessage, PlanForm, ui, type PlanOptions } from "./index";

type Node = VNode | string | number | boolean | null | undefined | Node[];
function text(n: Node): string {
  if (n == null || typeof n === "boolean") return "";
  if (typeof n === "string" || typeof n === "number") return String(n);
  if (Array.isArray(n)) return n.map(text).join(" ");
  const props = (n.props ?? {}) as Record<string, unknown>;
  if (typeof n.type === "function") return text((n.type as (p: unknown) => Node)(props));
  return text(props.children as Node);
}
const options: PlanOptions = {
  me: "Dan", today: "2026-11-29", kids: [{ id: "loui", name: "Loui" }],
  projects: [{ id: "p", name: "Kamp" }],
  types: [{ id: "toets", label: "Toets", level: "cockpit" }, { id: "anders", label: "Anders", level: "cockpit" }],
};

describe("plan UI", () => {
  it("registers as the plan sheet and a Taken section", () => {
    const r = buildRegistry({ plan: ui });
    expect(r.plan).not.toBeNull();
    expect(r.tabSections("taken").map((s) => s.id)).toEqual(["concepten"]);
  });
  it("renders the form in Dutch with the options", () => {
    const t = text(PlanForm({ options, date: "2026-12-01", onClose: () => undefined }) as Node).replace(/\s+/g, " ");
    for (const w of ["Titel", "Soort", "Datum", "Voor wie", "Agenda", "Project", "Kamp", "Opslaan", "Annuleren"]) expect(t).toContain(w);
    expect(text(ConceptForm({ onClose: () => undefined }) as Node)).toContain("Bewaar als concept");
  });
  it("says what a save created, in Dutch (HC-32)", () => {
    expect(plannedMessage(" Verjaardag oma Riet ", 2)).toBe("Verjaardag oma Riet gepland, 2 taken gemaakt");
    expect(plannedMessage("Tandarts", 1)).toBe("Tandarts gepland, 1 taak gemaakt");
    expect(plannedMessage("Tandarts", 0)).toBe("Tandarts gepland");
  });
  it("lists drafts as concept", () => {
    expect(text(DraftsView({ data: { drafts: [{ id: "1", text: "iets met oma", createdAt: "x" }] }, discard: () => undefined }) as Node)).toContain("concept");
    expect(text(DraftsView({ data: { drafts: [] }, discard: () => undefined }) as Node)).toContain("Geen concepten");
  });
});
