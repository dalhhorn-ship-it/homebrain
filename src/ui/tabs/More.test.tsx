// HC-62: Instellingen left Meer (own destination); Meer lists only the sections features contribute.
import { describe, expect, it, vi } from "vitest";
import { Mount } from "../../../tests/acceptance/ipad-kanban-layout/harness";

vi.mock("preact/hooks", async () => (await import("../../../tests/acceptance/ipad-kanban-layout/harness")).hooksMock);

import { MoreView } from "./More";

describe("MoreView", () => {
  it("lists the contributed sections and no Instellingen row", () => {
    const C = () => null;
    const m = new Mount(<MoreView sections={[{ id: "wandscherm", title: "Wandscherm", order: 40, component: C }]} />);
    m.render();
    const names = m.buttons().map((b) => m.text([b]));
    expect(names).toEqual(["Wandscherm"]);
  });
});
