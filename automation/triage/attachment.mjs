#!/usr/bin/env node
// Triage run helper (HC-56, ADR 0021): checks one mail attachment before the model reads it. No network. Thin CLI over
// src/features/triage/domain/attachment.ts (all rules live there).
//   attachment.mjs save        bytes on stdin -> prints one JSON line {path, kind, pages?, code?}
//                              no `code` = readable. Files are written under random names (never the attachment's name)
//                              in <tmp>/triage-att; a refused file is not written (path is ""), except over_page_limit.
//   attachment.mjs docx <path> prints the document's text (one paragraph per line, max 50,000 chars); exit 1 plus the
//                              code on stderr when the file is refused (e.g. a zip bomb), no partial text.
//   attachment.mjs clean       removes the scratch directory.
// Usage: npx tsx automation/triage/attachment.mjs <command>
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { assess, AttachmentError, docxText, MAX_ATTACHMENT_BYTES } from "../../src/features/triage/domain/attachment.ts";

const dir = process.env.TRIAGE_ATT_DIR || join(tmpdir(), "triage-att");
const [cmd, arg] = process.argv.slice(2);

/** Reads stdin up to one byte past the limit: a bigger file is `too_large` without holding all of it. */
async function readStdin() {
  const chunks = [];
  let n = 0;
  for await (const c of process.stdin) {
    chunks.push(c);
    n += c.length;
    if (n > MAX_ATTACHMENT_BYTES) break;
  }
  return Buffer.concat(chunks);
}

if (cmd === "save") {
  const bytes = await readStdin();
  const a = assess(bytes);
  const out = { path: "", kind: a.kind };
  if (a.pages !== undefined) out.pages = a.pages;
  if (a.code) out.code = a.code;
  if (!a.code || a.code === "over_page_limit") {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    out.path = join(dir, `${randomUUID()}.${a.ext}`);
    writeFileSync(out.path, bytes, { mode: 0o600 });
  }
  console.log(JSON.stringify(out));
  process.exit(0);
} else if (cmd === "docx" && arg) {
  try {
    process.stdout.write(docxText(readFileSync(arg)) + "\n");
  } catch (e) {
    console.error(e instanceof AttachmentError ? e.code : "unreadable");
    process.exit(1);
  }
} else if (cmd === "clean") {
  rmSync(dir, { recursive: true, force: true });
} else {
  console.error("usage: attachment.mjs save | docx <path> | clean");
  process.exit(2);
}
