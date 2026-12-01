// Static checks on the wall page (HC-37 criterion 13): text-only rendering, no inline script, no token in a path or query.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const html = readFileSync("public/wall.html", "utf8");
const js = readFileSync("public/wall.js", "utf8");

describe("wall page", () => {
  it("has no inline script or style attribute and loads one script file", () => {
    expect(html.match(/<script\b[^>]*>/g)).toEqual(['<script src="/wall.js">']);
    expect(html).not.toMatch(/<script[^>]*>\s*[^<\s]/);
    expect(html).not.toMatch(/\sstyle=|\son[a-z]+=/i);
  });
  it("sets server text only with textContent, never as markup", () => {
    expect(js).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(|new Function/);
  });
  it("sends the token as a header only", () => {
    expect(js).toContain('Authorization: "Bearer " + token');
    expect(js).not.toMatch(/token=|\?t=|"\/api\/wall[^"]*" \+ token/);
  });
  it("keeps every control at 44px or more and the page itself from scrolling", () => {
    const css = readFileSync("public/wall.css", "utf8") + readFileSync("public/board.css", "utf8"); // page rules + shared board rules (HC-40)
    expect(css).toMatch(/\.btn, \.seg button \{[^}]*min-height: 44px; min-width: 44px/);
    expect(css).toMatch(/\.tile \{[^}]*min-height: 48px/);
    expect(css).toMatch(/html, body \{[^}]*overflow: hidden/);
    expect(css).toMatch(/\.blocks \{[^}]*overflow-y: auto/); // a busy column scrolls, not the page
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,6}\b/); // design-system tokens only
    for (const t of ["Verjaardag", "Deadline", "Overig"]) expect(css).toMatch(new RegExp(`\\.block\\.t-${t} \\.tag \\{[^}]*color: var\\(--`)); // HC-43: own colour per tag
  });
  it("shows the fixed Dutch strings of the design", () => {
    for (const s of ["Mijn week", "Weektaken", "Vandaag"]) expect(html + js).toContain(s);
    for (const s of ["Vrije dag, geen vaste blokken", "Deze link werkt niet meer", "Offline, laatste gegevens getoond", "klaar", "meer"]) expect(js).toContain(s);
  });
});
