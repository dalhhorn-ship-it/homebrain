#!/usr/bin/env node
// Tiny client for the delivery run contract. The only network target is $APP_URL/api/delivery/v1.
// Usage:
//   node outbox-client.mjs claim [limit]                 -> prints {leaseSeconds, items: [{id, op, idemKey, payload}]}
//   node outbox-client.mjs ack <id> < ack.json           -> ack.json = {idemKey, result: done|gone|failed, externalId?, code?, echo}
//   node outbox-client.mjs finish < report.json          -> report.json = {tokensIn, tokensOut, counts: {delivered, skipped, refused, errors, ...}}
// Env: APP_URL, DELIVERY_TOKEN. The token is never printed. Exit code 0 on 2xx, 1 on any other status (422 = echo refused, the outbox halts).
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
// Cloud runs reach the app only through the session's HTTPS proxy, which also adds the saved token. Node 22's fetch ignores
// HTTPS_PROXY unless NODE_USE_ENV_PROXY=1 (a variable the environment cannot set), so re-run this script once with it.
if ((process.env.HTTPS_PROXY || process.env.https_proxy) && !process.env.NODE_USE_ENV_PROXY) {
  const r = spawnSync(process.execPath, process.argv.slice(1), { stdio: "inherit", env: { ...process.env, NODE_USE_ENV_PROXY: "1", NODE_NO_WARNINGS: "1" } });
  process.exit(r.status ?? 1);
}

const { APP_URL, DELIVERY_TOKEN } = process.env;
if (!APP_URL || !DELIVERY_TOKEN) {
  console.error("APP_URL and DELIVERY_TOKEN are required");
  process.exit(2);
}
const base = `${APP_URL.replace(/\/+$/, "")}/api/delivery/v1`;

export async function call(path, body) {
  const res = await fetch(`${base}${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${DELIVERY_TOKEN}`, "Content-Type": "application/json" },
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
  case "claim": out = await call("/outbox/claim", { limit: Number(a[0] ?? 20) }); break;
  case "ack": out = await call(`/outbox/${encodeURIComponent(a[0])}/ack`, JSON.parse(readFileSync(0, "utf8"))); break;
  case "finish": out = await call("/finish", JSON.parse(readFileSync(0, "utf8"))); break;
  default:
    console.error("unknown command");
    process.exit(2);
}
console.log(JSON.stringify(out.json));
process.exit(out.status >= 200 && out.status < 300 ? 0 : 1);
