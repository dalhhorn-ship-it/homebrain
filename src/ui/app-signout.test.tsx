// HC-33 audit (TD-054 a): signing out (session lost) also clears the "no access" state, so the next sign-in does not meet a stale 403 screen.
import { describe, expect, it, vi } from "vitest";
import type { VNode } from "preact";

const calls: { i: number; v: unknown }[] = [];
let n = 0;
vi.mock("preact/hooks", () => ({
  useState: (init: unknown) => {
    const i = n++;
    const v = typeof init === "function" ? (init as () => unknown)() : init;
    return [v === undefined ? "Dan" : v, (x: unknown) => { calls.push({ i, v: x }); }]; // the session check state starts undefined: show it signed in
  },
  useEffect: () => undefined,
  useRef: (v: unknown) => ({ current: v }),
  useCallback: (f: unknown) => f,
}));

import { App } from "./App";

describe("App.signedOut", () => {
  it("clears denied and the user", () => {
    n = 0;
    const tree = App({ registry: { tabSections: () => [], meerSections: [], plan: null } as never }) as VNode<{ onUnauthorized: () => void }>;
    tree.props.onUnauthorized();
    const setters = calls.map((c) => c.v);
    expect(setters).toContain(false); // setDenied(false)
    expect(setters).toContain(null); // setMe(null)
  });
});
