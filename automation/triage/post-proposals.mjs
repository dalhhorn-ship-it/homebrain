#!/usr/bin/env node
// Tiny client for the triage runner contract. The only network target is $APP_URL/api/automation/v1.
// Usage:
//   node post-proposals.mjs start [triage|backfill]          -> prints {runId, limit}
//   node post-proposals.mjs check <id> [<id>...]             -> prints {processed: [...]}
//   node post-proposals.mjs mail <runId> < proposal.json     -> (JSON may carry rfcMessageId = the mail's Message-ID header, passed through as is) prints {outcome, created, dropped, review, duplicates}
//   node post-proposals.mjs uitjes < uitjes.md               -> posts the file text unchanged to /uitjes
//   node post-proposals.mjs error <runId> <messageId> <code>
//   node post-proposals.mjs finish <runId> <tokensIn> <tokensOut> <leftOver>
// Env: APP_URL, AUTOMATION_TOKEN. The token is never printed.
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
// Cloud runs reach the app only through the session's HTTPS proxy, which also adds the saved token. Node 22's fetch ignores
// HTTPS_PROXY unless NODE_USE_ENV_PROXY=1 (a variable the environment cannot set), so re-run this script once with it.
if ((process.env.HTTPS_PROXY || process.env.https_proxy) && !process.env.NODE_USE_ENV_PROXY) {
  const r = spawnSync(process.execPath, process.argv.slice(1), { stdio: "inherit", env: { ...process.env, NODE_USE_ENV_PROXY: "1", NODE_NO_WARNINGS: "1" } });
  process.exit(r.status ?? 1);
}

const { APP_URL, AUTOMATION_TOKEN } = process.env;
if (!APP_URL || !AUTOMATION_TOKEN) {
  console.error("APP_URL and AUTOMATION_TOKEN are required");
  process.exit(2);
}
const base = `${APP_URL.replace(/\/+$/, "")}/api/automation/v1`;

export async function call(path, body) {
  const res = await fetch(`${base}${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${AUTOMATION_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = { error: "bad_response" }; }
  return { status: res.status, json };
}

const [cmd, ...a] = process.argv.slice(2);
let out;
switch (cmd) {
  case "start": out = await call("/runs", { automation: a[0] ?? "triage" }); break;
  case "check": out = await call("/processed-check", { messageIds: a }); break;
  case "mail": out = await call(`/runs/${a[0]}/mails`, JSON.parse(readFileSync(0, "utf8"))); break;
  case "uitjes": { // HC-31: the Drive file text, unchanged, as text/markdown; prints {status: stored|replaced|unchanged}
    const res = await fetch(`${base}/uitjes`, { method: "POST", headers: { Authorization: `Bearer ${AUTOMATION_TOKEN}`, "Content-Type": "text/markdown" }, body: readFileSync(0, "utf8") });
    const t = await res.text();
    let json; try { json = JSON.parse(t); } catch { json = { error: "bad_response" }; }
    out = { status: res.status, json };
    break;
  }
  case "error": out = await call(`/runs/${a[0]}/errors`, { messageId: a[1], code: a[2] }); break;
  case "finish": out = await call(`/runs/${a[0]}/finish`, { tokensIn: Number(a[1]), tokensOut: Number(a[2]), leftOver: Number(a[3]) }); break;
  default:
    console.error("unknown command");
    process.exit(2);
}
console.log(JSON.stringify(out.json));
// 409 on `mail` means the 30-mail limit is reached: the caller counts the rest as left over.
process.exit(out.status >= 200 && out.status < 300 ? 0 : out.status === 409 ? 3 : 1);
