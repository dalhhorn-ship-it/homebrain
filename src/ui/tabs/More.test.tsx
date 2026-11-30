// HC-38: the settings section keeps one component identity across renders; a new function each render re-mounts the open
// matrix (the screen closed after every toggle and focus fell to BODY). The tiny renderer cannot see a re-mount, so compare types.
import { describe, expect, it, vi } from "vitest";
import { Mount } from "../../../tests/acceptance/ipad-kanban-layout/harness";

vi.mock("preact/hooks", async () => (await import("../../../tests/acceptance/ipad-kanban-layout/harness")).hooksMock);

import { MoreView } from "./More";

const typesIn = (v: any, out: unknown[] = []): unknown[] => {
  if (v == null || typeof v !== "object") return out;
  if (Array.isArray(v)) { v.forEach((x) => typesIn(x, out)); return out; }
  if (typeof v.type === "function") out.push(v.type);
  typesIn(v.props?.children, out);
  return out;
};

describe("MoreView settings section", () => {
  it("renders the open Instellingen section with the same component type every time", () => {
    const seen: unknown[][] = [];
    function Probe() {
      seen.push(typesIn(MoreView({ sections: [], me: "Dan", onLogout: () => undefined, initial: "instellingen" } as any)));
      return null;
    }
    const m = new Mount(<Probe />);
    m.render();
    expect(seen.length).toBeGreaterThanOrEqual(2);
    const settingsOf = (t: unknown[]) => t[t.length - 1];
    expect(settingsOf(seen[1]!)).toBe(settingsOf(seen[0]!));
  });
});
