// Phone Mijn week: "Taken deze week" rows are tickable (design C of docs/specs/mobile-cockpit-dws.md: rows with a 44px checkbox).
import { h } from "preact";
import { describe, expect, it, vi } from "vitest";
import { installEnv, Mount, P1, type N } from "../../../../tests/acceptance/mobile-ux-act-paths/helpers";
vi.mock("preact/hooks", async () => (await import("../../../../tests/acceptance/mobile-ux-act-paths/helpers")).hooks);
import { PhoneWeek } from "./phone-week";

const KID = { id: "L", name: "Loui" };
const week = {
  kid: KID, kids: [KID], week: { monday: "2026-11-30", sunday: "2026-12-06", isoWeek: 49, label: "30 november t/m 6 december" }, today: "2026-12-02", prev: null, next: null,
  days: ["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"].map((date) => ({ date, note: null, blocks: [] })),
  tasks: [{ id: "t1", title: "Oefenen: Engels song 5", due: "2026-12-03", done: false, late: true }], more: 0, progress: { done: 0, total: 1 },
};
const boxes = (m: Mount) => m.all((n: N) => n.props.role === "checkbox");

describe("PhoneWeek task ticking", () => {
  it("ticks a task with one tap, shows it done at once, and sends done=true", async () => {
    installEnv(P1);
    const onTick = vi.fn(async () => true);
    const m = new Mount(h(PhoneWeek as never, { weeks: [week], onTick }));
    await m.settle();
    expect(boxes(m)).toHaveLength(1);
    expect(boxes(m)[0]!.props["aria-checked"]).toBe(false);
    await m.click(boxes(m)[0]!);
    expect(onTick).toHaveBeenCalledWith("t1", true);
    expect(boxes(m)[0]!.props["aria-checked"]).toBe(true);
  });
  it("reverts the tick when saving fails", async () => {
    installEnv(P1);
    const m = new Mount(h(PhoneWeek as never, { weeks: [week], onTick: async () => false }));
    await m.settle();
    await m.click(boxes(m)[0]!);
    await m.settle();
    expect(boxes(m)[0]!.props["aria-checked"]).toBe(false);
  });
  it("stays read-only without a tick handler", async () => {
    installEnv(P1);
    const m = new Mount(h(PhoneWeek as never, { weeks: [week] }));
    await m.settle();
    expect(boxes(m)).toHaveLength(0);
  });
});
