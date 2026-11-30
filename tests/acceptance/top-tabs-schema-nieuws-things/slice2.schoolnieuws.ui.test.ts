// HC-35 slice 2 (PRD top-tabs-schema-nieuws-things, criteria 7-8): Schoolnieuws as a top tab. Through the Shell on laptop width with the
// real feature UIs. Deep links go through the public SectionProps.onOpenSection(id) (a probe Meer section calls it).
// Not covered (PRD names no mechanism): the "focused item" part of c8 (onOpenSection takes only an id) - see manifest questions.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { stubFetch } from "../ipad-kanban-layout/harness";
import { load } from "../ipad-kanban-layout/data";
import { deepLink, gotoTop, isCurrent, meerHas, mountShell, tabBtn } from "./helpers";

vi.mock("preact/hooks", async () => (await import("../ipad-kanban-layout/harness")).hooksMock);
vi.mock("../../../src/ui/api", async (orig) => ({ ...(await orig<any>()), usePoll: (await import("../ipad-kanban-layout/harness")).pollMock }));

const NEWS = [
  { id: "n1", text: "- Studiedag op 3 december, de kinderen zijn vrij.\n- Zwemmen gaat gewoon door.", group_name: "Groep 6B", kid_id: null, created_at: "2026-11-24T10:00:00Z" },
];
beforeEach(() => { stubFetch(); load({ news: NEWS }); });
afterEach(() => { vi.unstubAllGlobals(); });

describe("HC-35 slice 2: Schoolnieuws tab", () => {
  it("c7: the top bar has a Schoolnieuws tab; tapping it shows the archive with the news text", async () => {
    const m = await mountShell("laptop");
    expect(tabBtn(m, "Schoolnieuws"), "Schoolnieuws in the top bar").toBeTruthy();
    await gotoTop(m, "Schoolnieuws");
    expect(isCurrent(tabBtn(m, "Schoolnieuws")!), "the tab is marked current").toBe(true);
    const t = m.text();
    expect(t).toContain("Studiedag op 3 december");
    expect(t).toContain("Zwemmen gaat gewoon door");
  });

  it("c7: Meer no longer lists Schoolnieuws", async () => {
    const m = await mountShell("laptop");
    await gotoTop(m, "Meer");
    expect(meerHas(m, /Schoolnieuws/), "Meer menu entry Schoolnieuws").toBe(false);
  });

  it("c8: the section id 'schoolnieuws' (onOpenSection) switches to the Schoolnieuws top tab", async () => {
    const m = await mountShell("laptop");
    await deepLink(m, "schoolnieuws");
    expect(isCurrent(tabBtn(m, "Schoolnieuws")!), "Schoolnieuws tab current").toBe(true);
    expect(isCurrent(tabBtn(m, "Meer")!), "not Meer").toBe(false);
    expect(m.text()).toContain("Studiedag op 3 december");
  });
});
