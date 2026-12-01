// HC-48: "Mijn week" is a top tab right after Overzicht; Meer keeps only the "Wandscherm" row.
import { describe, expect, it } from "vitest";
import { buildRegistry } from "../../../ui/registry";
import { ui as views } from "../../views/ui";
import { ui } from "./index";

describe("Mijn week top tab", () => {
  it("sits after Overzicht; Meer has Wandscherm and no Mijn week row", () => {
    const reg = buildRegistry({ views, "loui-week": ui } as never);
    const labels = reg.topTabs.map((t) => t.label);
    expect(labels.slice(0, 3)).toEqual(["Overzicht", "Mijn week", "Kalender"]);
    expect(reg.meerSections.map((s) => s.title)).toEqual(["Wandscherm"]);
  });
});
