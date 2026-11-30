import { describe, expect, it } from "vitest";
import { toCardView } from "../../features/views/domain/views";
import type { CardRow } from "../../core/model";
import { applyFilters, applyPatch, deadlineBucket, inScope, noticeFor, NO_FILTERS } from "./board";

const row = (o: Partial<CardRow>): CardRow => ({
  id: "c", system_key: null, title: "T", notes: "", due: null, owner: "Dan", status: "open", column: "todo", type: "taak",
  test_date_id: null, kid_id: null, position: 0, created_at: "2026-11-01T00:00:00Z", ...o,
} as CardRow);
const cards = [
  toCardView(row({ id: "a", column: "todo" })), toCardView(row({ id: "b", column: "todo" })),
  toCardView(row({ id: "c", column: "doing", owner: "Unassigned" })), toCardView(row({ id: "d", column: "done", status: "done" })),
];
const ids = (cs: typeof cards, col: string) => cs.filter((c) => c.column === col).map((c) => c.id);

describe("board logic", () => {
  it("scopes by owner", () => {
    expect(cards.filter((c) => inScope(c, "mine", "Dan")).map((c) => c.id)).toEqual(["a", "b", "d"]);
    expect(cards.filter((c) => inScope(c, "unassigned", "Dan")).map((c) => c.id)).toEqual(["c"]);
    expect(cards.filter((c) => inScope(c, "all", "Dan"))).toHaveLength(4);
  });
  it("buckets deadlines around a Wednesday", () => {
    const t = "2026-11-25";
    expect(deadlineBucket(null, t)).toBe("none");
    expect(deadlineBucket("2026-11-24", t)).toBe("overdue");
    expect(deadlineBucket("2026-11-29", t)).toBe("week"); // Sunday
    expect(deadlineBucket("2026-11-30", t)).toBe("later");
    const f = applyFilters([toCardView(row({ id: "x", due: "2026-11-26", kid_id: "loui" }))], { ...NO_FILTERS, deadline: "week", kidId: "loui" }, t);
    expect(f).toHaveLength(1);
    expect(applyFilters(f, { ...NO_FILTERS, kidId: "edial" }, t)).toHaveLength(0);
  });
  it("applies a move with placement", () => {
    expect(ids(applyPatch(cards, "a", { column: "done", placeAfter: null }), "done")).toEqual(["a", "d"]);
    expect(ids(applyPatch(cards, "a", { column: "done", placeAfter: "d" }), "done")).toEqual(["d", "a"]);
    expect(ids(applyPatch(cards, "a", { column: "done" }), "done")).toEqual(["d", "a"]);
    expect(applyPatch(cards, "a", { column: "done" }).find((c) => c.id === "a")!.done).toBe(true);
    expect(ids(applyPatch(cards, "a", { placeAfter: "b" }), "todo")).toEqual(["b", "a"]);
  });
  it("merges plain fields in place and ignores unknown ids", () => {
    const p = applyPatch(cards, "c", { owner: "Partner", title: "Nieuw" });
    expect(p.map((c) => c.id)).toEqual(["a", "b", "c", "d"]);
    expect(p[2]).toMatchObject({ owner: "Partner", title: "Nieuw" });
    expect(applyPatch(cards, "zzz", { owner: "Dan" })).toBe(cards);
  });
});

describe("notices for hand changes (HC-32)", () => {
  const mine = toCardView(row({ id: "m", owner: "Dan", column: "doing" }));
  const done = toCardView(row({ id: "x", owner: "Dan", column: "done", status: "done" }));
  it("reassigning names the person and restores the previous owner", () => {
    expect(noticeFor(mine, { owner: "Partner" }, "Dan")).toEqual({ text: "Gegeven aan Partner", restore: { owner: "Dan" } });
    expect(noticeFor(toCardView(row({ owner: "Partner" })), { owner: "Dan" }, "Dan")).toEqual({ text: "Overgenomen", restore: { owner: "Partner" } });
    expect(noticeFor(mine, { owner: "Unassigned" }, "Dan")?.text).toBe("Niet meer toegewezen");
    expect(noticeFor(mine, { owner: "Dan" }, "Dan")).toBeNull();
  });
  it("ticking says Klaar and undo returns to the column it came from; unticking says Weer open", () => {
    expect(noticeFor(mine, { column: "done" }, "Dan")).toEqual({ text: "Klaar", restore: { column: "doing" } });
    expect(noticeFor(done, { column: "todo" }, "Dan")).toEqual({ text: "Weer open", restore: { column: "done" } });
    expect(noticeFor(mine, { column: "todo" }, "Dan")).toBeNull();
  });
});
