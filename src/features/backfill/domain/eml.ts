// MIME/.eml parser for the HC-7 backfill: splits one forwarded batch (outer mail with message/rfc822
// attachments) into individual messages. Pure and offline. Mail content is data: nothing is executed or fetched.
// Images are ignored, PDFs are only listed (never parsed), only plain text (HTML stripped as fallback) is kept.

export const MAX_TEXT_CHARS = 20_000;
const MAX_DEPTH = 6;

export interface AttachmentInfo { filename: string; contentType: string }
export interface ParsedMail {
  messageId: string;
  from: string;
  subject: string;
  /** ISO UTC, "YYYY-MM-DDTHH:MM:SSZ"; "" when the Date header is missing or unparsable. */
  sentAt: string;
  text: string;
  attachments: AttachmentInfo[];
}

interface Part { headers: Map<string, string>; body: string }

function splitPart(raw: string): Part {
  const s = raw.replace(/\r\n/g, "\n");
  const i = s.indexOf("\n\n");
  const head = i < 0 ? s : s.slice(0, i);
  const body = i < 0 ? "" : s.slice(i + 2);
  const headers = new Map<string, string>();
  let last = "";
  for (const line of head.split("\n")) {
    if (/^[ \t]/.test(line) && last) { headers.set(last, `${headers.get(last)} ${line.trim()}`); continue; }
    const m = /^([!-9;-~]+):[ \t]*(.*)$/.exec(line);
    if (!m) continue;
    last = m[1]!.toLowerCase();
    if (!headers.has(last)) headers.set(last, m[2]!.trim());
  }
  return { headers, body };
}

function param(value: string | undefined, name: string): string {
  if (!value) return "";
  const m = new RegExp(`;\\s*${name}\\*?=\\s*(?:"([^"]*)"|([^;\\s]*))`, "i").exec(value);
  return m ? (m[1] ?? m[2] ?? "") : "";
}
const mediaType = (v: string | undefined) => (v ?? "text/plain").split(";")[0]!.trim().toLowerCase();

function bytesToText(bytes: Uint8Array, charset: string): string {
  try { return new TextDecoder(charset || "utf-8").decode(bytes); } catch { return new TextDecoder("utf-8").decode(bytes); }
}

function qpBytes(s: string): Uint8Array {
  const joined = s.replace(/=\n/g, "");
  const out: number[] = [];
  for (let i = 0; i < joined.length; i++) {
    const hex = joined.slice(i + 1, i + 3);
    if (joined[i] === "=" && /^[0-9A-Fa-f]{2}$/.test(hex)) { out.push(parseInt(hex, 16)); i += 2; }
    else out.push(...new TextEncoder().encode(joined[i]!));
  }
  return Uint8Array.from(out);
}
function b64Bytes(s: string): Uint8Array {
  try { return Uint8Array.from(atob(s.replace(/\s+/g, "")), (c) => c.charCodeAt(0)); } catch { return new Uint8Array(); }
}

function decodeBody(p: Part): string {
  const enc = (p.headers.get("content-transfer-encoding") ?? "").trim().toLowerCase();
  const charset = param(p.headers.get("content-type"), "charset");
  if (enc === "base64") return bytesToText(b64Bytes(p.body), charset);
  if (enc === "quoted-printable") return bytesToText(qpBytes(p.body), charset);
  return p.body;
}

/** RFC 2047 encoded words in headers. */
export function decodeHeader(v: string): string {
  return v
    .replace(/(\?=)\s+(?==\?)/g, "$1")
    .replace(/=\?([^?]+)\?([bBqQ])\?([^?]*)\?=/g, (_m, cs: string, e: string, t: string) =>
      e.toLowerCase() === "b" ? bytesToText(b64Bytes(t), cs) : bytesToText(qpBytes(t.replace(/_/g, " ")), cs));
}

function stripHtml(h: string): string {
  return h.replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ").replace(/<br\s*\/?>|<\/(p|div|li|tr|h\d)>/gi, "\n")
    .replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'").replace(/&amp;/g, "&");
}
const tidy = (t: string) => t.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim().slice(0, MAX_TEXT_CHARS);

/** Sent date as ISO UTC from an RFC 5322 Date header. */
export function parseSentAt(v: string | undefined): string {
  if (!v) return "";
  const t = Date.parse(v.replace(/\s*\([^)]*\)\s*$/, ""));
  return Number.isNaN(t) ? "" : new Date(t).toISOString().replace(/\.\d{3}Z$/, "Z");
}

/** FNV-1a: stable synthetic id when a message has no Message-ID header (idempotency still holds). */
function fnv(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, "0");
}

interface Collected { text: string[]; html: string[]; attachments: AttachmentInfo[]; nested: string[] }

function walk(p: Part, out: Collected, depth: number): void {
  const type = mediaType(p.headers.get("content-type"));
  const disp = p.headers.get("content-disposition") ?? "";
  const filename = decodeHeader(param(disp, "filename") || param(p.headers.get("content-type"), "name"));
  if (type === "message/rfc822") { if (depth < MAX_DEPTH) out.nested.push(p.body); return; }
  if (type.startsWith("multipart/")) {
    const boundary = param(p.headers.get("content-type"), "boundary");
    if (!boundary || depth >= MAX_DEPTH) return;
    const marker = `--${boundary}`;
    const chunks: string[][] = [];
    let closed = false;
    for (const line of p.body.split("\n")) {
      if (line === `${marker}--`) { closed = true; continue; }
      if (line === marker) { chunks.push([]); closed = false; continue; }
      if (!closed) chunks.at(-1)?.push(line);
    }
    for (const c of chunks) walk(splitPart(c.join("\n")), out, depth + 1);
    return;
  }
  if (type === "application/pdf" || /\.pdf$/i.test(filename)) {
    out.attachments.push({ filename: filename || "attachment.pdf", contentType: "application/pdf" });
    return;
  }
  if (type.startsWith("image/")) return; // ignored by design
  if (disp.toLowerCase().startsWith("attachment")) {
    out.attachments.push({ filename: filename || "attachment", contentType: type });
    return;
  }
  if (type === "text/plain") out.text.push(decodeBody(p));
  else if (type === "text/html") out.html.push(decodeBody(p));
}

function toMail(raw: string): { mail: ParsedMail; nested: string[] } {
  const p = splitPart(raw);
  const out: Collected = { text: [], html: [], attachments: [], nested: [] };
  walk(p, out, 0);
  const h = (n: string) => decodeHeader(p.headers.get(n) ?? "");
  const from = h("from");
  const subject = h("subject");
  const sentAt = parseSentAt(p.headers.get("date"));
  const text = tidy(out.text.length ? out.text.join("\n") : stripHtml(out.html.join("\n")));
  const rawId = (p.headers.get("message-id") ?? "").trim().replace(/^<|>$/g, "");
  const messageId = rawId || `noid-${fnv([from, sentAt, subject, text.slice(0, 200)].join("|"))}`;
  return { mail: { messageId, from, subject, sentAt, text, attachments: out.attachments }, nested: out.nested };
}

/**
 * Split an .eml (a batch wrapper with message/rfc822 attachments, or one plain message) into individual messages.
 * The wrapper of a batch is not itself a message. Nested forwards are flattened in document order.
 * Duplicate Message-IDs inside the batch are returned once.
 */
export function parseBatch(eml: string): ParsedMail[] {
  const result: ParsedMail[] = [];
  const seen = new Set<string>();
  const visit = (raw: string, depth: number, isRoot: boolean) => {
    const { mail, nested } = toMail(raw);
    if (!(isRoot && nested.length) && !seen.has(mail.messageId)) { seen.add(mail.messageId); result.push(mail); }
    if (depth < MAX_DEPTH) for (const n of nested) visit(n, depth + 1, false);
  };
  visit(eml, 0, true);
  return result;
}
