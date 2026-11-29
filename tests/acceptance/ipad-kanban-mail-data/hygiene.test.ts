// HC-27 acceptance (PRD ipad-kanban-mail-data): only c12 is testable from the PRD alone. The import command's name, CLI and payload
// path are not stated (see manifest questions), so c1-c11 and c13-c14 (apart from the live-D1 steps, which are operator-run) are not written.
import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const tracked = () => execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" }).split("\0").filter(Boolean);

describe("HC-27 import hygiene", () => {
  it("c12: tracked fixtures and docs hold only example.* addresses, and the local payload folder is gitignored", () => {
    const files = tracked().filter((f) => /(^|\/)fixtures\//.test(f) || f.startsWith("docs/"));
    expect(files.length).toBeGreaterThan(0);
    const bad: string[] = [];
    for (const f of files) {
      let text: string;
      try { text = readFileSync(f, "utf8"); } catch { continue; }
      for (const m of text.matchAll(/[A-Za-z0-9._%+-]+@([A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,})/g)) {
        if (!/(^|\.)(example\.[a-z]+|voorbeeld\.nl)$/i.test(m[1]!)) bad.push(`${f}: ${m[1]}`);
      }
    }
    expect(bad).toEqual([]);
    // the folder named in the PRD scope (item 1); `git check-ignore` exits 0 when the path is ignored
    let ignored = true;
    try { execFileSync("git", ["check-ignore", "-q", ".local/mail-import/payload.json"]); } catch { ignored = false; }
    expect(ignored, ".local/mail-import/ must be gitignored").toBe(true);
  });
});
