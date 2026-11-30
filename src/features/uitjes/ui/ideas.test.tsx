import { describe, expect, it } from "vitest";
import type { VNode } from "preact";
import { BriefView } from "./index";

type Node = VNode | string | number | boolean | null | undefined | Node[];
function text(n: Node): string {
  if (n == null || typeof n === "boolean") return "";
  if (typeof n === "string" || typeof n === "number") return String(n);
  if (Array.isArray(n)) return n.map(text).join(" ");
  const props = (n.props ?? {}) as Record<string, unknown>;
  if (typeof n.type === "function") return text((n.type as (p: unknown) => Node)(props));
  return text(props.children as Node);
}
function findAll(n: Node, pred: (p: Record<string, unknown>, tag: unknown) => boolean, out: Record<string, unknown>[] = []): Record<string, unknown>[] {
  if (n == null || typeof n !== "object") return out;
  if (Array.isArray(n)) { n.forEach((c) => findAll(c, pred, out)); return out; }
  const props = (n.props ?? {}) as Record<string, unknown>;
  if (pred(props, n.type)) out.push(props);
  if (typeof n.type === "function") return findAll((n.type as (p: unknown) => Node)(props), pred, out);
  return findAll(props.children as Node, pred, out);
}
const squash = (s: string) => s.replace(/\s+/g, " ").trim();
const TODAY = "2026-11-30";

describe("BriefView (HC-35 slice 3)", () => {
  const md = "## December\n\nIntro.\n\n- **Artis** za 12 dec [site](https://www.artis.nl/nl)\n- Strand zonder link\n- Trap [klik](javascript:alert(1)) 2026-12-20";
  it("renders each list item as a card with Bron link (new tab, noopener noreferrer) or 'geen link'; headings and paragraphs as before", () => {
    const tree = <BriefView text={md} today={TODAY} onPlan={() => undefined} />;
    const s = squash(text(tree));
    expect(s).toContain("December Intro.");
    expect(findAll(tree, (p) => p["data-idea"] !== undefined)).toHaveLength(3);
    const bron = findAll(tree, (p) => p.class === "source");
    expect(bron).toHaveLength(1);
    expect(bron[0]).toMatchObject({ href: "https://www.artis.nl/nl", target: "_blank", rel: "noopener noreferrer" });
    expect(findAll(tree, (p) => p["data-no-link"] !== undefined)).toHaveLength(2);
    expect(findAll(tree, (_p, tag) => tag === "a").every((p) => !String(p.href).startsWith("javascript:"))).toBe(true);
    expect(s).toContain("za 12 dec");
  });
  it("'+ Agenda' hands the Plan sheet the title, type Uitje, the link in the notes and the date; nothing else happens", () => {
    const got: unknown[] = [];
    const tree = <BriefView text={md} today={TODAY} onPlan={(p) => got.push(p)} />;
    const buttons = findAll(tree, (p, tag) => tag === "button" && typeof p.onClick === "function");
    expect(buttons).toHaveLength(3);
    (buttons[0]!.onClick as () => void)();
    (buttons[1]!.onClick as () => void)();
    expect(got).toEqual([
      { title: "Artis", type: "uitje", date: "2026-12-12", notes: "Bron: https://www.artis.nl/nl" },
      { title: "Strand zonder link", type: "uitje", notes: "" },
    ]);
  });
  it("a brief without list items renders as before, without cards", () => {
    const tree = <BriefView text={"# Kop\n\nAlleen tekst."} today={TODAY} />;
    expect(findAll(tree, (p) => p["data-idea"] !== undefined)).toHaveLength(0);
    expect(squash(text(tree))).toBe("Kop Alleen tekst.");
  });
});
