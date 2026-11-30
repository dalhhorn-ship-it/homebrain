// Sheet (HC-32): Escape closes and returns focus to the opener, Tab wraps inside the dialog, openerOf prefers the event's element.
import { describe, expect, it, vi } from "vitest";
import type { VNode } from "preact";

vi.mock("preact/hooks", () => ({
  useRef: (v: unknown) => ({ current: v }),
  useEffect: () => undefined,
}));

import { openerOf, Sheet } from "./sheet";

const dialogOf = (opener: { focus(): void }, onClose: () => void) => {
  const root = Sheet({ label: "Plan", onClose, opener: opener as unknown as HTMLElement, children: () => "x" }) as VNode<any>;
  return (root.props.children as VNode<any>).props;
};

describe("Sheet", () => {
  it("is a modal dialog; Escape closes it and focuses the opener", () => {
    const focus = vi.fn(); const onClose = vi.fn();
    const p = dialogOf({ focus }, onClose);
    expect(p.role).toBe("dialog");
    expect(p["aria-modal"]).toBe("true");
    const e = { key: "Escape", preventDefault: vi.fn(), stopPropagation: vi.fn() };
    p.onKeyDown(e);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(focus).toHaveBeenCalledTimes(1);
  });

  it("Tab on the last control wraps to the first, Shift+Tab on the first wraps to the last", () => {
    const first = { focus: vi.fn() }, last = { focus: vi.fn() };
    const p = dialogOf({ focus: vi.fn() }, vi.fn());
    const box = { querySelectorAll: () => [first, last] };
    vi.stubGlobal("document", { activeElement: last });
    p.onKeyDown({ key: "Tab", shiftKey: false, currentTarget: box, preventDefault: vi.fn() });
    expect(first.focus).toHaveBeenCalledTimes(1);
    vi.stubGlobal("document", { activeElement: first });
    p.onKeyDown({ key: "Tab", shiftKey: true, currentTarget: box, preventDefault: vi.fn() });
    expect(last.focus).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });

  it("openerOf takes the event's element when it can focus, else the active element", () => {
    const active = { focus: vi.fn() }, tapped = { focus: vi.fn() };
    vi.stubGlobal("document", { activeElement: active });
    expect(openerOf({ currentTarget: tapped } as unknown as Event)).toBe(tapped);
    expect(openerOf({ currentTarget: {} } as unknown as Event)).toBe(active);
    expect(openerOf()).toBe(active);
    vi.unstubAllGlobals();
  });
});
