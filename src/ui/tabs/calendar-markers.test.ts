// HC-33 slice 8: which markers a calendar day gets, and which greyed days stay at normal strength.
import { describe, expect, it } from "vitest";
import { toDateView } from "../../features/views/domain/views";
import { dateRow } from "../../../tests/acceptance/ipad-kanban-layout/data";
import { isUpcomingOut, markerKinds } from "./Calendar";

const on = (kind: string) => toDateView(dateRow({ id: kind, start: "2026-11-14", kind: kind as never }));

describe("markerKinds", () => {
  it("gives one marker per kind in a fixed order, never one per item", () => {
    expect(markerKinds([on("event"), on("test"), on("deadline"), toDateView(dateRow({ id: "e2", start: "2026-11-14", kind: "event" }))])).toEqual(["test", "deadline", "event"]);
  });
  it("leaves holidays and study days to the day tint, and groups unknown kinds under other", () => {
    expect(markerKinds([on("holiday"), on("study_day")])).toEqual([]);
    expect(markerKinds([on("birthday"), on("other")])).toEqual(["birthday", "other"]);
  });
});

describe("isUpcomingOut", () => {
  it("is true only for days of another month that are not in the past", () => {
    expect(isUpcomingOut("2026-12-02", 11, "2026-11-30")).toBe(true);
    expect(isUpcomingOut("2026-10-27", 11, "2026-11-30")).toBe(false);
    expect(isUpcomingOut("2026-11-30", 11, "2026-11-30")).toBe(false);
  });
});
