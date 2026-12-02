// Deterministic post-processing of the model's per-mail proposal (ADR 0004, "Triage runner contract").
// The model classifies; this module validates, resolves dates, drops the past, attributes kids, de-duplicates,
// routes doubt to review and builds the Dutch summary. Mail content is data: nothing here executes or sends it.
import { z } from "zod";
import { createProposedDate, dedupKey, duplicatePayload, nearMatch, normaliseTitle, pairKeyOf, practiceKey, practiceMoments, startDateOf, type DateKind, type DateRow, type ProposedDate, type Store } from "../../../core";
import { channelAllows, loadChannelSettings } from "../../../core/channels";
import type { Db } from "../../../platform/db";
import { addDays, todayLocal, type Clock } from "../../../platform/clock";
import { bumpCounts, claimMailSlot, releaseMailSlot, summaryIdForSource, type ProcessedStore } from "../store";
import { amsterdamToUtc, resolveWhen, whenSchema } from "./when";

export const MAX_MAILS_PER_RUN = 30;
export const REVIEW_CONFIDENCE = 0.7;
export { practiceKey };
export const MAX_BODY_BYTES = 100_000;
/** HC-56: an item read from an attachment stays below REVIEW_CONFIDENCE (so it goes to Review) unless the run marks it `printed`. */
export const ATTACHMENT_CONFIDENCE_CAP = 0.69;
export const ATTACHMENT_SKIP_CODES = ["too_large", "unsupported_type", "unreadable", "encrypted", "over_page_limit", "over_cap"] as const;

const str = (max: number) => z.string().trim().min(1).max(max);

/** ADR 0003 T2 (HC-16 audit): mail-derived text reaches calendar invites and the digest, where clients turn links into
 * clickable ones. Remove URLs, email addresses and bare web domains so injected mail cannot plant phishing links. */
export const LINK_REMOVED = "[link verwijderd]";
// Mail text is hostile: "info (at) evil (dot) nl" and "info[at]evil.nl" are addresses too.
const OBFUSCATED_EMAIL = /[^\s<>"'(),;:]+\s*[[(]\s*at\s*[\])]\s*[a-z0-9-]+(?:\s*(?:\.|[[(]\s*dot\s*[\])])\s*[a-z0-9-]+)+/gi;
// Any label.tld[/path], TLD matched case-insensitively (2-24 letters): mail and calendar clients linkify "Evil.Com" and
// "bank.Nl/login" too (review 2026-11-30). Side effect, accepted as the safe side for a phishing filter: words glued to a
// full stop without a space ("mee.dan", "Weekend.Me", "St.Maarten") are removed as well; "blz.12" and "i.v.m." stay.
const BARE_DOMAIN = /\b(?:[A-Za-z0-9-]+\.)+[A-Za-z]{2,24}(?![A-Za-z0-9])(?:\/\S*)?/g;
const LINKS = [
  /\b[a-z][a-z0-9+.-]*:\/\/\S+/gi, // any scheme://...
  OBFUSCATED_EMAIL,
  /\bwww\.\S+/gi,
  /[^\s<>"'(),;:]+@[^\s<>"'(),;:]+\.[a-z]{2,}/gi, // email addresses
  BARE_DOMAIN,
];
// Must run after the length cap (str(max) before transform): the regexes can backtrack quadratically on long input.
export function scrubLinks(s: string): string {
  let out = s;
  for (const re of LINKS) out = out.replace(re, LINK_REMOVED);
  return out.replace(/\s{2,}/g, " ").trim();
}
// The marker is longer than a short link ("a.nl"), so the result is cut back to the field's cap.
const text = (max: number) => str(max).transform((s) => scrubLinks(s).slice(0, max).trimEnd());

/** HC-56: file name as source label. Control and bidi characters go, long names are cut to 80 (never rejected), links are not scrubbed
 * (a name like "brief.pdf" is not a link and the label is shown as plain text only, never in an invite or the digest). */
// eslint-disable-next-line no-control-regex
const attachmentName = z.string().transform((s) => s.replace(/[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80).trim()).pipe(z.string().min(1));

const itemSchema = z.object({
  type: z.enum(["date", "test", "card", "bring", "change"]),
  title: text(200),
  when: whenSchema.default({}),
  group: str(60).optional(),
  kind: z.enum(["study_day", "holiday", "birthday", "event", "deadline", "test", "other"]).optional(),
  attend: z.boolean().optional(),
  confidence: z.number().min(0).max(1),
  /** HC-32: marker on a card item. Honoured only for socialschools.eu senders; owner never comes from the payload. */
  action: z.literal("drive_drop").optional(),
  change: z.object({ action: z.enum(["moved", "cancelled", "approved"]), newWhen: whenSchema.optional() }).strict().optional(),
  /** HC-56: the item was read from this attachment. Without `printed`, confidence is capped below the review threshold. */
  attachment: attachmentName.optional(),
  printed: z.literal(true).optional(),
}).strict().transform((i) => (i.attachment && !i.printed ? { ...i, confidence: Math.min(i.confidence, ATTACHMENT_CONFIDENCE_CAP) } : i));

export const proposalSchema = z.object({
  summary: z.array(text(300)).max(5),
  group: str(60).optional(),
  items: z.array(itemSchema).max(40),
}).strict().superRefine((p, ctx) => {
  if (p.items.length > 0 && p.summary.length < 3) ctx.addIssue({ code: "custom", message: "summary needs 3 to 5 bullets" });
  if (p.items.some((i) => i.type === "change" && !i.change)) ctx.addIssue({ code: "custom", message: "change item needs change" });
});
export type Proposal = z.infer<typeof proposalSchema>;

export const mailSchema = z.object({
  messageId: str(300),
  from: str(320),
  subject: z.string().max(300).default(""),
  sentAt: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?Z$/),
  proposal: proposalSchema,
  /** HC-56: what the run did with this mail's attachments. Counts only (T12): no names, no content. */
  attachments: z.object({
    read: z.number().int().min(0).max(5).default(0),
    skipped: z.object(Object.fromEntries(ATTACHMENT_SKIP_CODES.map((c) => [c, z.number().int().min(0).max(20).optional()])) as Record<(typeof ATTACHMENT_SKIP_CODES)[number], z.ZodOptional<z.ZodNumber>>).strict().default({}),
  }).strict().optional(),
  /** RFC 822 Message-ID header, angle brackets stripped; printable, no spaces, max 300. Malformed = whole POST rejected (never reaches a URL). */
  rfcMessageId: z.string().trim().transform((s) => s.replace(/^<|>$/g, "")).pipe(z.string().min(1).max(300).regex(/^[\x21-\x7e]+$/)).optional(),
}).strict();
export type MailInput = z.input<typeof mailSchema>;

/** Allowlist entries are full addresses or "@domain". Fails closed when unset or empty. */
export function parseSender(from: string): string | null {
  const found = [...new Set((from.match(/[^\s<>"',;()]+@[^\s<>"',;()]+/g) ?? []).map((a) => a.toLowerCase()))];
  if (found.length !== 1) return null;
  const addr = found[0]!;
  if (addr.split("@").length !== 2) return null; // multi-@ (quoted local part etc.)
  if (from.toLowerCase().split(addr).join("").includes("@")) return null; // stray @ elsewhere, e.g. a quoted local part
  return addr;
}

/** Exact, case-insensitive domain of a parsed sender (lastIndexOf "@"), never a suffix match. */
export function senderDomain(from: string): string | null {
  const a = parseSender(from);
  return a ? a.slice(a.lastIndexOf("@") + 1) : null;
}

export function isAllowedSender(raw: string | undefined, from: string): boolean {
  const list = (raw ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  if (!list.length) return false;
  // Strict: exactly one distinct address anywhere in the (model-supplied) header, else reject as ambiguous.
  const addr = parseSender(from);
  if (!addr) return false;
  const dom = addr.slice(addr.lastIndexOf("@"));
  // "@domain" matches that exact domain; a full address matches exactly; an entry without "@" matches nothing.
  return list.some((e) => (e.startsWith("@") ? dom === e : e.includes("@") ? addr === e : false));
}

export interface MailResult {
  outcome: "processed" | "skipped" | "already_processed";
  created: { dates: number; cards: number };
  dropped: number;
  review: number;
  duplicates: number;
  /** HC-55: proposals held for the parent; set only when a new review item was made. */
  possibleDuplicates?: number;
  /** HC-51: items not made because a Kanban switch is off. */
  skippedBySetting?: number;
  skippedNote?: string;
  summary?: string;
}
export type SubmitResult =
  | { kind: "ok"; body: MailResult }
  | { kind: "limit" }
  | { kind: "no_run" }
  | { kind: "invalid"; message: string };

export interface TriageDeps { db: Db; store: Store; processed: ProcessedStore; clock: Clock; allowlist: string | undefined; driveOwner?: string }

const zero = (outcome: MailResult["outcome"]): MailResult => ({ outcome, created: { dates: 0, cards: 0 }, dropped: 0, review: 0, duplicates: 0 });

export async function startRun(store: Store, automation: "triage" | "backfill"): Promise<{ runId: string; limit: number }> {
  const run = await store.createRunReport({ automation });
  await store.updateRunReport(run.id, { counts: { mails: 0, skipped: 0, dates: 0, cards: 0, review: 0, dropped: 0, droppedPast: 0, droppedBoilerplate: 0, duplicates: 0, skippedBySetting: 0 } });
  return { runId: run.id, limit: MAX_MAILS_PER_RUN };
}

/** HC-51: the run result line for items a Kanban switch dropped. */
export const skippedText = (n: number): string => `${n} overgeslagen door instelling`;

export async function finishRun(store: Store, clock: Clock, runId: string, input: { tokensIn: number; tokensOut: number; leftOver: number }) {
  const run = await store.getRunReport(runId);
  if (!run || run.status !== "running") return null;
  const status = run.errors.length || input.leftOver ? "partial" : "ok";
  return store.updateRunReport(runId, {
    finishedAt: clock.now().toISOString(), status, tokensIn: input.tokensIn, tokensOut: input.tokensOut,
    counts: { ...run.counts, leftOver: input.leftOver },
  });
}

export async function recordError(store: Store, runId: string, messageId: string, code: string): Promise<boolean> {
  const run = await store.getRunReport(runId);
  if (!run || run.status !== "running") return false;
  await store.updateRunReport(runId, { errors: [...run.errors, `${messageId}:${code}`].slice(-200) });
  return true;
}

export function whatWeDid(c: { dates: number; cards: number; review: number; dropped: number }): string {
  const tail = `${c.dropped} verwijderd omdat voorbij`;
  if (c.dates + c.cards + c.review === 0) return `Wat we ermee deden: Niets nieuws: 0 Dates, 0 Cards, ${tail}.`;
  return `Wat we ermee deden: ${c.dates} ${c.dates === 1 ? "Date" : "Dates"}, ${c.cards} ${c.cards === 1 ? "Card" : "Cards"}, ${c.review} voor controle, ${tail}.`;
}

/** Drive files (ADR 0007) arrive as `drive:<fileId>@<modifiedTime>`: no sender allowlist, source kind import, always reviewed. */
export const isDriveId = (id: string): boolean => /^drive:[A-Za-z0-9_-]+@\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/.test(id);
/** Only a well-formed Drive id sent with from "drive" skips the allowlist; anything else is a normal mail. */
export const skipsAllowlist = (id: string, from: string): boolean => from === "drive" && isDriveId(id);

/** HC-32: owner/assignee never come from the payload. Drop them (mail, proposal, items) before the strict parse so they cannot matter. */
function dropOwnerFields(input: unknown): unknown {
  const strip = (o: unknown): unknown => {
    if (!o || typeof o !== "object" || Array.isArray(o)) return o;
    const { owner: _o, assignee: _a, ...rest } = o as Record<string, unknown>;
    return rest;
  };
  const m = strip(input) as Record<string, unknown>;
  if (!m || typeof m !== "object" || Array.isArray(m)) return m;
  const p = strip(m.proposal) as Record<string, unknown>;
  if (p && typeof p === "object" && Array.isArray(p.items)) p.items = p.items.map(strip);
  return { ...m, proposal: p };
}

/** run_reports.counts keys of one mail's attachments (alpha-only keys, see bumpCounts). */
export function attachmentCounts(a: z.output<typeof mailSchema>["attachments"]): Record<string, number> {
  if (!a) return {};
  const camel = (c: string) => "att" + c.split("_").map((w) => w[0]!.toUpperCase() + w.slice(1)).join("");
  const out: Record<string, number> = { attRead: a.read, attSkipped: 0 };
  for (const c of ATTACHMENT_SKIP_CODES) { const n = a.skipped[c] ?? 0; out[camel(c)] = n; out.attSkipped! += n; }
  return out;
}

export async function submitMail(deps: TriageDeps, runId: string, input: unknown): Promise<SubmitResult> {
  const { store, processed, clock } = deps;
  const parsed = mailSchema.safeParse(dropOwnerFields(input));
  if (!parsed.success) return { kind: "invalid", message: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ").slice(0, 300) };
  const mail = parsed.data;
  const run = await store.getRunReport(runId);
  if (!run || run.status !== "running") return { kind: "no_run" };

  if (await processed.isProcessed(mail.messageId)) return { kind: "ok", body: zero("already_processed") };
  if (!skipsAllowlist(mail.messageId, mail.from) && !isAllowedSender(deps.allowlist, mail.from)) {
    await bumpCounts(deps.db, runId, { skipped: 1 });
    return { kind: "ok", body: zero("skipped") };
  }
  if ((run.counts.mails ?? 0) >= MAX_MAILS_PER_RUN) return { kind: "limit" };

  // Claim the message first (atomic insert-or-ignore): a concurrent run that lost the race creates nothing.
  if (!(await processed.mark(mail.messageId, runId, "processed", clock.now().toISOString(), parseSender(mail.from)))) {
    return { kind: "ok", body: zero("already_processed") };
  }
  // The cap is enforced by one conditional UPDATE (the read above is only the cheap early exit).
  if (!(await claimMailSlot(deps.db, runId, MAX_MAILS_PER_RUN))) {
    await processed.unmark(mail.messageId);
    return { kind: "limit" };
  }
  let res: MailResult;
  try {
    res = await processProposal(deps, mail);
  } catch (e) {
    await releaseMailSlot(deps.db, runId);
    await processed.unmark(mail.messageId); // retried next run
    throw e;
  }
  await bumpCounts(deps.db, runId, {
    dates: res.created.dates, cards: res.created.cards, review: res.review, dropped: res.dropped, droppedPast: res.dropped, droppedBoilerplate: 0, duplicates: res.duplicates, possibleDuplicates: res.possibleDuplicates ?? 0, skippedBySetting: res.skippedBySetting ?? 0, ...attachmentCounts(mail.attachments),
  });
  if (res.skippedBySetting) res.skippedNote = skippedText(res.skippedBySetting);
  return { kind: "ok", body: res };
}

type AttachmentPayload = { source: string };
export const DRIVE_DROP_DOMAIN = "socialschools.eu";
const DRIVE_DROP_NOTES = [
  "1. Open de Social Schools-app en zoek het bericht met de klassenbrief.",
  "2. Kies Delen en deel de brief (bijlage) met Drive.",
  "3. Sla hem op in de Drive-map 'Key docs'.",
].join("\n");

/** HC-55: when `p` is not an exact duplicate but looks like an existing Date, stores (or finds) the proposal on a
 *  `possible_duplicate` review item and returns the existing Date. Nothing else is created. null = go on and create. */
async function holdNearDuplicate(store: Store, p: ProposedDate, exact: DateRow | undefined): Promise<{ existingId: string; isNew: boolean } | null> {
  // The dedup key leaves out the time, so an all-day Date plus a timed proposal is still a question (AC 5), not a silent duplicate.
  if (exact && !(exact.all_day && !p.allDay)) return null;
  const dates = await store.listDates();
  const near = dates
    .filter((d) => d.status !== "rejected")
    .map((d) => ({ d, score: nearMatch(p, { kind: d.kind, title: d.title, start: d.start, kidId: d.kid_id }) }))
    .filter((x): x is { d: typeof x.d; score: number } => x.score !== null)
    .sort((x, y) => y.score - x.score);
  // The parent already kept this proposal apart from one of the candidates: it is decided, not asked again.
  const priors = await Promise.all(near.map(({ d }) => store.findPossibleDuplicate(pairKeyOf(d.id, p))));
  const decisionOf = (r: { payload?: string | null } | null): string | undefined => {
    try { return (JSON.parse(r?.payload ?? "{}") as { decision?: string }).decision; } catch { return undefined; } // unreadable counts as undecided
  };
  if (priors.some((r) => decisionOf(r) === "apart")) return null;
  for (const [i, { d, score }] of near.entries()) {
    if (!priors[i]) {
      await store.createReviewItem({
        targetType: "date", targetId: d.id, reason: "possible_duplicate", confidence: score,
        payload: duplicatePayload.parse({ pairKey: pairKeyOf(d.id, p), score, proposed: p }),
      });
      return { existingId: d.id, isNew: true };
    }
    return { existingId: d.id, isNew: false };
  }
  return null;
}

async function processProposal(deps: TriageDeps, mail: z.output<typeof mailSchema>): Promise<MailResult> {
  const { store, clock } = deps;
  const settings = await loadChannelSettings(deps.db);
  const drive = isDriveId(mail.messageId);
  const source = { kind: drive ? "import" as const : "mail" as const, ref: mail.messageId, rfcId: drive ? null : mail.rfcMessageId ?? null };
  const today = todayLocal(clock);
  const res = zero("processed");
  const sender = parseSender(mail.from);
  const driveDropOk = !drive && sender !== null && senderDomain(mail.from) === DRIVE_DROP_DOMAIN;
  const driveOwner = deps.driveOwner === "Partner" ? "Partner" : "Dan"; // server config only, never the payload
  const links: { type: "date" | "card"; id: string }[] = [];
  const pendingReview: { reason: string; confidence: number | null; payload?: AttachmentPayload }[] = []; // attached to the summary once it exists
  const reviews: { type: "date" | "card"; id: string; reason: string; confidence: number | null; payload?: AttachmentPayload }[] = [];
  let payload: AttachmentPayload | undefined; // set per item: the review card shows where an attachment item came from

  const link = (type: "date" | "card", id: string) => { if (!links.some((l) => l.type === type && l.id === id)) links.push({ type, id }); };
  const flag = (type: "date" | "card", id: string, reason: string, confidence: number | null) => reviews.push({ type, id, reason, confidence, payload });

  // Security audit 2026-12-02: only a Date that existed before this proposal may be auto-approved (T21, HC-53 non-goal).
  const preexisting = mail.proposal.items.some((i) => i.type === "change" && i.change?.action === "approved")
    ? new Set((await store.listDates()).map((d) => d.id)) : new Set<string>();

  for (const item of mail.proposal.items) {
    const group = item.group ?? mail.proposal.group;
    const kid = group ? await store.resolveGroup(group) : null;
    const kidId = kid?.id ?? null;
    const r = resolveWhen(item.when, mail.sentAt);
    const lowConf = item.confidence < REVIEW_CONFIDENCE;
    payload = item.attachment ? { source: `bijlage: ${item.attachment}` } : undefined;

    if (item.type === "change") {
      if (item.change!.action === "approved") await handleApproval(store, item, r, kidId, mail, res, pendingReview, source.kind, preexisting);
      else await handleChange(store, item, r, kidId, mail, res, pendingReview, source.kind);
      continue;
    }

    if (driveDropOk && item.type === "card" && item.action === "drive_drop") {
      const word = /nieuwsbrief/i.test(`${mail.subject} ${item.title}`) ? "Nieuwsbrief" : "Klassenbrief";
      const { card } = await store.createCard({
        title: `${word}${group ? ` ${group}` : ""} in Drive-map 'Key docs' zetten`.slice(0, 200), notes: DRIVE_DROP_NOTES, type: "taak",
        owner: driveOwner, due: addDays(today, 1), kidId: kidId ?? null, systemKey: `triage|drive_drop|${mail.messageId}`.slice(0, 100), source,
      });
      link("card", card.id);
      continue;
    }

    if (r.status === "unresolved") {
      if (item.type === "card" || item.type === "bring") {
        if (!channelAllows(settings, "kanban", item.type === "bring" ? "meenemen" : "taak")) { res.skippedBySetting = (res.skippedBySetting ?? 0) + 1; continue; }
        await createCard(item, null, kidId, group, lowConf);
      } else {
        pendingReview.push({ reason: `unresolved_date: ${item.title}`.slice(0, 200), confidence: item.confidence, payload });
        res.review++;
      }
      continue;
    }
    const lastDay = r.endDate ?? r.date;
    if (r.status === "ok" && lastDay < today) { res.dropped++; continue; }
    if (item.type === "card" || item.type === "bring") {
      if (!channelAllows(settings, "kanban", item.type === "bring" ? "meenemen" : "taak")) { res.skippedBySetting = (res.skippedBySetting ?? 0) + 1; continue; }
      await createCard(item, r.date, kidId, group, lowConf, r.status === "ambiguous");
      continue;
    }

    const kind: DateKind = item.type === "test" ? "test" : (item.kind ?? "event");
    const allDay = !r.time;
    const proposed: ProposedDate = {
      title: item.title, kind, kidId, allDay, confidence: item.confidence, attend: item.attend ?? false, visibility: "cockpit", notes: "",
      start: r.time ? amsterdamToUtc(r.date, r.time) : r.date,
      end: r.endDate && allDay ? r.endDate : null,
      source, group: group ?? null, ambiguous: r.status === "ambiguous",
    };
    // HC-55: an exact dedup-key match keeps the silent dedup below; otherwise a near-match is held for the parent to decide.
    const exact = (await store.listDates()).find((d) => d.dedup_key === dedupKey(proposed));
    const held = await holdNearDuplicate(store, proposed, exact);
    if (held) {
      link("date", held.existingId);
      if (held.isNew) res.possibleDuplicates = (res.possibleDuplicates ?? 0) + 1; else res.duplicates++;
      continue;
    }
    // A mail that repeats an existing Date never starts a practice-card series (a test without cards was made that way);
    // it can still complete a series (HC-36) and a retry of this very mail (partly written before) finishes its cards.
    const withCards = !exact
      || (await store.sourceLinks("date", exact.id)).some((l) => l.ref === source.ref)
      || (await store.listCards()).some((c) => c.test_date_id === exact.id && c.type === "oefenen");
    const practiceOn = channelAllows(settings, "kanban", "oefenen");
    const { date, created, cards } = await createProposedDate(store, proposed, today, withCards && practiceOn);
    if (!practiceOn && withCards && created && item.type === "test") res.skippedBySetting = (res.skippedBySetting ?? 0) + practiceMoments(r.date, today).length;
    link("date", date.id);
    if (created) {
      res.created.dates++;
      if (lowConf) flag("date", date.id, "low_confidence", item.confidence);
      if (drive) flag("date", date.id, "drive_source", item.confidence);
      if (r.status === "ambiguous") flag("date", date.id, "ambiguous_date", item.confidence);
      if (group && !kid) flag("date", date.id, "unknown_group", item.confidence);
    } else res.duplicates++;
    for (const c of cards) {
      link("card", c.id);
      if (c.created) res.created.cards++; else res.duplicates++;
    }
  }

  async function createCard(item: z.output<typeof itemSchema>, due: string | null, kidId: string | null, group: string | undefined, lowConf: boolean, ambiguous = false) {
    const type = item.type === "bring" ? "meenemen" : "taak";
    const key = ["triage", type, normaliseTitle(item.title) || item.title.toLowerCase(), due ?? "", kidId ?? ""].join("|").slice(0, 100);
    const { card, created } = await store.createCard({ title: item.title, type, due, kidId, systemKey: key, source });
    link("card", card.id);
    if (!created) { res.duplicates++; return; }
    res.created.cards++;
    if (lowConf) flag("card", card.id, "low_confidence", item.confidence);
    if (drive) flag("card", card.id, "drive_source", item.confidence);
    if (ambiguous) flag("card", card.id, "ambiguous_date", item.confidence);
    if (group && !kidId) flag("card", card.id, "unknown_group", item.confidence);
  }

  // Summary: bullets plus the "what we did" line, linked to everything it produced.
  // Idempotent per target and reason: a retry after a partial write adds no second item.
  const ensureReview = async (r: { targetType: "date" | "card" | "summary"; targetId: string; reason: string; confidence: number | null; payload?: AttachmentPayload }) => {
    const dup = (await store.listReviewItems("open")).some((x) => x.target_id === r.targetId && x.reason === r.reason);
    if (!dup) await store.createReviewItem(r);
  };
  for (const f of reviews) { await ensureReview({ targetType: f.type, targetId: f.id, reason: f.reason, confidence: f.confidence, payload: f.payload }); res.review++; }
  const summaryKid = mail.proposal.group ? await store.resolveGroup(mail.proposal.group) : null;
  const bullets = mail.proposal.summary.length ? mail.proposal.summary.map((b) => `- ${b}`).join("\n") : "Niets voor ons.";
  const text = `${bullets}\n${whatWeDid({ dates: res.created.dates, cards: res.created.cards, review: res.review, dropped: res.dropped })}`;
  const earlier = await summaryIdForSource(deps.db, mail.messageId);
  const summary = (earlier ? await store.getSummary(earlier) : null)
    ?? await store.createSummary({ text, kidId: summaryKid?.id ?? null, groupName: mail.proposal.group ?? null, source, links });
  if (drive && links.length === 0 && pendingReview.length === 0) { pendingReview.push({ reason: "drive_source", confidence: null }); res.review++; }
  for (const p of pendingReview) await ensureReview({ targetType: "summary", targetId: summary.id, reason: p.reason, confidence: p.confidence, payload: p.payload });
  res.summary = summary.text;
  return res;
}

/** HC-53: the Date an approval mail is about. Exact normalised title + start date (+kid) first; else the only non-rejected
 * Date on that start date (+kid or kid-less) whose title names "bso" or "opvang". More than one candidate = no match. */
function matchApproval(dates: DateRow[], title: string, date: string | null, kidId: string | null): DateRow | null {
  const key = normaliseTitle(title);
  const kidOk = (d: DateRow) => !kidId || !d.kid_id || d.kid_id === kidId;
  const onDay = (d: DateRow) => date === null || startDateOf(d.start) === date;
  const exact = dates.filter((d) => normaliseTitle(d.title) === key && onDay(d) && kidOk(d));
  const live = exact.filter((d) => d.status !== "rejected");
  if (live.length > 1) return null;
  if (live.length === 1) return live[0]!;
  if (exact.length) return exact[0]!; // only rejected: the caller raises a review item
  if (date === null) return null;
  const cands = dates.filter((d) => d.status !== "rejected" && onDay(d) && kidOk(d) && /bso|opvang/.test(normaliseTitle(d.title)));
  return cands.length === 1 ? cands[0]! : null;
}

async function handleApproval(
  store: Store, item: z.output<typeof itemSchema>, r: ReturnType<typeof resolveWhen>, kidId: string | null,
  mail: z.output<typeof mailSchema>, res: MailResult, pendingReview: { reason: string; confidence: number | null }[], sourceKind: "mail" | "import",
  preexisting: ReadonlySet<string>,
): Promise<void> {
  const match = r.status === "unresolved" ? null : matchApproval(await store.listDates(), item.title, r.date, kidId);
  const ref = { kind: sourceKind, ref: mail.messageId, rfcId: sourceKind === "mail" ? mail.rfcMessageId ?? null : null } as const;
  const review = async (reason: string, id: string) => {
    if (!(await store.listReviewItems("open")).some((x) => x.target_id === id && x.reason === reason))
      await store.createReviewItem({ targetType: "date", targetId: id, reason, confidence: item.confidence });
  };
  if (!match) {
    pendingReview.push({ reason: `Goedgekeurd (geen Date gevonden): ${item.title}`.slice(0, 200), confidence: item.confidence });
  } else if (match.status === "rejected") {
    await review("Goedgekeurd?", match.id); // never overwrite a rejected Date
    await store.addSourceLink("date", match.id, ref);
  } else if (item.confidence >= REVIEW_CONFIDENCE && sourceKind === "mail" && preexisting.has(match.id)) {
    await store.setDateApproved(match.id, true);
    await store.addSourceLink("date", match.id, ref);
    return;
  } else {
    await review("Goedgekeurd?", match.id);
    await store.addSourceLink("date", match.id, ref);
  }
  res.review++;
}

async function handleChange(
  store: Store, item: z.output<typeof itemSchema>, r: ReturnType<typeof resolveWhen>, kidId: string | null,
  mail: z.output<typeof mailSchema>, res: MailResult, pendingReview: { reason: string; confidence: number | null }[], sourceKind: "mail" | "import",
): Promise<void> {
  const label = item.change!.action === "moved" ? "Verplaatst?" : "Geannuleerd?";
  const key = normaliseTitle(item.title);
  const match = (await store.listDates()).find((d) =>
    normaliseTitle(d.title) === key
    && (r.status === "unresolved" || startDateOf(d.start) === r.date)
    && (!kidId || !d.kid_id || d.kid_id === kidId));
  if (match) {
    await store.createReviewItem({ targetType: "date", targetId: match.id, reason: label, confidence: item.confidence });
    await store.addSourceLink("date", match.id, { kind: sourceKind, ref: mail.messageId, rfcId: sourceKind === "mail" ? mail.rfcMessageId ?? null : null });
  } else {
    pendingReview.push({ reason: `${label} (geen Date gevonden): ${item.title}`.slice(0, 200), confidence: item.confidence });
  }
  res.review++;
}


