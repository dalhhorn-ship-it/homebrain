// HC-56 acceptance helpers (PRD triage-attachments). Public surface only: createTestApp(), the automation API (ADR 0004),
// the src/core store API, /api/app (runs) and the helper CLI automation/triage/attachment.mjs (ADR 0021). Details: CONTRACT.md.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { item, setup as triageSetup, SENT_KLASSENBRIEF } from "../hc-phase1-triage/helpers";
import { findKey, parent, runsOf } from "../hc-phase1-review-runs/helpers";

export { findKey, runsOf, SENT_KLASSENBRIEF };
export const ROOT = resolve(__dirname, "../../..");
export const SENT = "2026-11-20T08:00:00Z";

export async function setup() {
  const s = await triageSetup();
  /** Like the shared runTriage but forwards the whole mail body (the shared postMail drops the `attachments` field). */
  async function runTriage(mails: any[]) {
    const { runId } = await s.startRun();
    const posts: { res: Response; status: number; body: any }[] = [];
    let left = 0;
    for (const m of mails) {
      const chk: any = await s.json(await s.call("POST", "/processed-check", { messageIds: [m.messageId] }));
      if ((chk?.processed ?? []).includes(m.messageId)) continue;
      const res = await s.call("POST", `/runs/${runId}/mails`, m);
      if (res.status === 409) { left++; continue; }
      posts.push({ res, status: res.status, body: await s.json(res) });
    }
    const fin = await s.finish(runId, left);
    return { runId, posts, finish: fin, left };
  }
  return { ...s, runTriage, me: await parent(s) };
}
export type S = Awaited<ReturnType<typeof setup>>;

/** An attachment-derived date item. Every field is explicit; `printed` true adds the flag, false leaves the key out. */
export const attItem = (title: string, name: string, confidence: number, printed: boolean, when: Record<string, unknown>) =>
  item("date", title, when, { kind: "event", confidence, attachment: name, ...(printed ? { printed: true } : {}) });

export type Att = { read: number; skipped: Record<string, number> } | undefined;
/** A mail with items and an optional mail-level attachments report (undefined = key absent). */
export const mail = (messageId: string, items: any[], attachments: Att, from: string, sentAt: string) =>
  ({ messageId, from, subject: "Bijlage", sentAt, proposal: { summary: ["Eerste punt", "Tweede punt", "Derde punt"], items }, ...(attachments === undefined ? {} : { attachments }) }) as any;
export const SCHOOL = "school@example.test";

export async function openReview(s: S) { return s.store.listReviewItems("open"); }
export const payloadOf = (r: any): any => { try { return r.payload ? JSON.parse(r.payload) : null; } catch { return null; } };
export const lastRun = async (s: S) => runsOf((await s.me.get("runs")).body)[0];
/** Count under key `att<Code>` (case-insensitive, searched anywhere in the run entry). */
export const attCount = (run: any, key: string): number => { const v = findKey(run, new RegExp(`^${key}$`, "i")); return typeof v === "number" ? v : -1; };

// ---- helper CLI -------------------------------------------------------------------------------------------------------
let fxDir: string | null = null;
/** Generates the fixtures once per test file into a temp dir. */
export function fixtures(): string {
  if (fxDir) return fxDir;
  const dir = mkdtempSync(join(tmpdir(), "triage-att-fx-"));
  const r = spawnSync("node", [join(ROOT, "tests/acceptance/triage-attachments/fixtures/make-fixtures.mjs"), dir], { encoding: "utf8" });
  if (r.status !== 0) throw new Error(`fixture generation failed: ${r.stderr}`);
  fxDir = dir;
  return dir;
}
export const fx = (name: string) => readFileSync(join(fixtures(), name));

/** Runs `npx tsx automation/triage/attachment.mjs <args>` from the repo root with stdin bytes. */
export function cli(args: string[], stdin: Buffer) {
  const r = spawnSync("npx", ["tsx", "automation/triage/attachment.mjs", ...args], { cwd: ROOT, input: stdin, timeout: 90_000, maxBuffer: 64 * 1024 * 1024, encoding: "utf8" });
  return { status: r.status, stdout: r.stdout ?? "", stderr: r.stderr ?? "", error: r.error };
}
/** `save` with the file's bytes on stdin; returns the JSON object printed on stdout (last JSON line). */
export function save(name: string): { path?: string; kind?: string; pages?: number; code?: string } {
  const r = cli(["save"], fx(name));
  const line = r.stdout.trim().split("\n").filter((l) => l.startsWith("{")).pop();
  if (!line) throw new Error(`save printed no JSON (status ${r.status}): ${r.stdout.slice(0, 200)} ${r.stderr.slice(0, 300)}`);
  return JSON.parse(line);
}
