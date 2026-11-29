#!/usr/bin/env node
// Offline helper for the backfill run: split one batch .eml into individual messages (no network, no file writes).
// Usage: npx tsx automation/backfill/parse-eml.mjs <batch.eml>   -> prints a JSON array:
//   [{messageId, from, subject, sentAt, text, attachments:[{filename, contentType}]}]
// PDFs are listed only, images are ignored. Output carries mail text: keep it in the run, never log it elsewhere.
import { readFileSync } from "node:fs";
import { parseBatch } from "../../src/features/backfill/domain/eml.ts";

const file = process.argv[2];
if (!file) {
  console.error("usage: parse-eml.mjs <batch.eml>");
  process.exit(2);
}
try {
  console.log(JSON.stringify(parseBatch(readFileSync(file, "utf8")))); // size is capped inside parseBatch
} catch (e) {
  console.error(e instanceof RangeError ? e.message : "parse_failed");
  process.exit(1);
}
