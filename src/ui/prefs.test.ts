import { afterEach, describe, expect, it, vi } from "vitest";
import { readPref, TASKS_VIEW_KEY, writePref } from "./prefs";

afterEach(() => vi.unstubAllGlobals());

describe("UI preferences", () => {
  it("round-trips a choice and never throws when storage is missing or refuses", () => {
    expect(readPref(TASKS_VIEW_KEY)).toBeNull(); // no localStorage in node
    const mem = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) });
    writePref(TASKS_VIEW_KEY, "bord");
    expect(readPref(TASKS_VIEW_KEY)).toBe("bord");
    vi.stubGlobal("localStorage", { getItem: () => { throw new Error("denied"); }, setItem: () => { throw new Error("denied"); } });
    expect(readPref(TASKS_VIEW_KEY)).toBeNull();
    expect(() => writePref(TASKS_VIEW_KEY, "lijst")).not.toThrow();
  });
});
