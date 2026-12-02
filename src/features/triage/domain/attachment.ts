// HC-56 (ADR 0021): deterministic checks on a mail attachment before the model reads it. Pure: bytes in, verdict out.
// The type comes from magic bytes (never the name or the MIME type), nothing is executed, embedded objects are ignored.
// Used by automation/triage/attachment.mjs (the run's helper); the Worker never sees attachment bytes.
import { inflateRawSync } from "node:zlib";

export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
export const MAX_PDF_PAGES = 10;
export const MAX_DOCX_CHARS = 50_000;
/** Zip limits: entries in the central directory, and the inflated size of the one entry we read. */
export const MAX_ZIP_ENTRIES = 2_000;
export const MAX_ENTRY_BYTES = 5 * 1024 * 1024;
const MAX_CONTENT_TYPES_BYTES = 256 * 1024;

export type AttachmentCode = "too_large" | "unsupported_type" | "unreadable" | "encrypted" | "over_page_limit";
export type AttachmentKind = "pdf" | "png" | "jpeg" | "webp" | "heic" | "gif" | "doc" | "docx" | "zip" | "unknown";
export interface Assessment { kind: AttachmentKind; ext: string; pages?: number; code?: AttachmentCode }

export class AttachmentError extends Error {
  constructor(public readonly code: AttachmentCode) { super(code); }
}

const EXT: Record<AttachmentKind, string> = { pdf: "pdf", png: "png", jpeg: "jpg", webp: "webp", heic: "heic", gif: "gif", doc: "doc", docx: "docx", zip: "zip", unknown: "bin" };
const at = (b: Uint8Array, off: number, sig: number[]) => sig.every((v, i) => b[off + i] === v);
const ascii = (b: Uint8Array, from: number, to: number) => String.fromCharCode(...b.subarray(from, to));

/** Kind by magic bytes only. A zip is "zip" here; `assess` looks inside to tell a Word file from the rest. */
export function sniff(b: Uint8Array): AttachmentKind {
  if (at(b, 0, [0x25, 0x50, 0x44, 0x46])) return "pdf"; // %PDF
  if (at(b, 0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "png";
  if (at(b, 0, [0xff, 0xd8, 0xff])) return "jpeg";
  if (at(b, 0, [0x52, 0x49, 0x46, 0x46]) && at(b, 8, [0x57, 0x45, 0x42, 0x50])) return "webp"; // RIFF....WEBP
  if (at(b, 4, [0x66, 0x74, 0x79, 0x70]) && /^(heic|heix|hevc|hevx|mif1|msf1)$/.test(ascii(b, 8, 12))) return "heic";
  if (at(b, 0, [0x47, 0x49, 0x46, 0x38])) return "gif";
  if (at(b, 0, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) return "doc"; // OLE: legacy .doc
  if (at(b, 0, [0x50, 0x4b, 0x03, 0x04])) return "zip";
  return "unknown";
}

interface ZipEntry { name: string; method: number; compSize: number; size: number; offset: number }

/** Reads the central directory. Throws AttachmentError("unreadable") for anything malformed or over the entry cap. */
export function zipEntries(b: Uint8Array): ZipEntry[] {
  const bad = () => new AttachmentError("unreadable");
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let eocd = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 22 - 65_535); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw bad();
  const total = dv.getUint16(eocd + 10, true);
  const cdSize = dv.getUint32(eocd + 12, true);
  let p = dv.getUint32(eocd + 16, true);
  if (total > MAX_ZIP_ENTRIES || p + cdSize > b.length) throw bad();
  const out: ZipEntry[] = [];
  for (let n = 0; n < total; n++) {
    if (p + 46 > b.length || dv.getUint32(p, true) !== 0x02014b50) throw bad();
    const nameLen = dv.getUint16(p + 28, true), extraLen = dv.getUint16(p + 30, true), commentLen = dv.getUint16(p + 32, true);
    if (p + 46 + nameLen > b.length) throw bad();
    out.push({
      name: new TextDecoder().decode(b.subarray(p + 46, p + 46 + nameLen)),
      method: dv.getUint16(p + 10, true), compSize: dv.getUint32(p + 20, true), size: dv.getUint32(p + 24, true), offset: dv.getUint32(p + 42, true),
    });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

/** Inflated bytes of one entry, bounded by `cap` (a zip bomb throws "unreadable"; nothing partial is returned). */
export function readEntry(b: Uint8Array, e: ZipEntry, cap: number): Uint8Array {
  const bad = () => new AttachmentError("unreadable");
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (e.size > cap || e.offset + 30 > b.length || dv.getUint32(e.offset, true) !== 0x04034b50) throw bad();
  const start = e.offset + 30 + dv.getUint16(e.offset + 26, true) + dv.getUint16(e.offset + 28, true);
  if (start + e.compSize > b.length) throw bad();
  const raw = b.subarray(start, start + e.compSize);
  if (e.method === 0) { if (raw.length > cap) throw bad(); return raw; }
  if (e.method !== 8) throw bad();
  try { return inflateRawSync(raw, { maxOutputLength: cap }); } catch { throw bad(); }
}

const findEntry = (es: ZipEntry[], name: string) => es.find((e) => e.name === name);

function assessZip(b: Uint8Array): Assessment {
  const es = zipEntries(b);
  const word = { kind: "zip" as const, ext: EXT.zip };
  if (es.some((e) => /(^|\/)vbaProject\.bin$/i.test(e.name))) return { ...word, code: "unsupported_type" };
  const ct = findEntry(es, "[Content_Types].xml");
  if (ct && new TextDecoder().decode(readEntry(b, ct, MAX_CONTENT_TYPES_BYTES)).includes("macroEnabled")) return { ...word, code: "unsupported_type" };
  const doc = findEntry(es, "word/document.xml");
  if (!doc) return { ...word, code: "unsupported_type" };
  readEntry(b, doc, MAX_ENTRY_BYTES); // refuses a bomb here, so `save` already says unreadable
  return { kind: "docx", ext: EXT.docx };
}

function assessPdf(b: Uint8Array): Assessment {
  const text = new TextDecoder("latin1").decode(b);
  const base = { kind: "pdf" as const, ext: EXT.pdf };
  if (/\/Encrypt\b/.test(text)) return { ...base, code: "encrypted" };
  let pages = (text.match(/\/Type\s*\/Page(?![A-Za-z])/g) ?? []).length;
  // PDF 1.5 object streams hide the page objects: fall back to the largest /Count of the page tree.
  if (pages === 0) pages = Math.max(0, ...[...text.matchAll(/\/Count\s+(\d{1,6})/g)].map((m) => Number(m[1])));
  if (pages === 0) return { ...base, code: "unreadable" };
  return pages > MAX_PDF_PAGES ? { ...base, pages, code: "over_page_limit" } : { ...base, pages };
}

/** The verdict for one attachment. No `code` means the model may read it. */
export function assess(b: Uint8Array): Assessment {
  const kind = sniff(b);
  if (b.length === 0) return { kind: "unknown", ext: EXT.unknown, code: "unreadable" };
  if (b.length > MAX_ATTACHMENT_BYTES) return { kind, ext: EXT[kind], code: "too_large" };
  try {
    switch (kind) {
      case "pdf": return assessPdf(b);
      case "zip": return assessZip(b);
      case "png": case "jpeg": case "webp": return { kind, ext: EXT[kind] };
      case "heic": case "gif": case "doc": return { kind, ext: EXT[kind], code: "unsupported_type" };
      default: return { kind: "unknown", ext: EXT.unknown, code: "unreadable" };
    }
  } catch (e) {
    return { kind, ext: EXT[kind], code: e instanceof AttachmentError ? e.code : "unreadable" };
  }
}

const decodeEntities = (s: string) => s.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|amp|lt|gt|quot|apos);/gi, (m, g: string) => {
  const k = g.toLowerCase();
  if (k === "amp") return "&";
  if (k === "lt") return "<";
  if (k === "gt") return ">";
  if (k === "quot") return '"';
  if (k === "apos") return "'";
  const cp = k.startsWith("#x") ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10);
  return cp > 0 && cp <= 0x10ffff && !(cp >= 0xd800 && cp <= 0xdfff) ? String.fromCodePoint(cp) : m;
});

/** Plain text of a .docx: the `<w:t>` runs of word/document.xml, one paragraph per line, at most 50,000 characters.
 * Everything else in the package (embedded objects, macros, linked files) is never opened. Throws AttachmentError. */
export function docxText(b: Uint8Array): string {
  if (b.length > MAX_ATTACHMENT_BYTES) throw new AttachmentError("too_large");
  const a = assess(b);
  if (a.code) throw new AttachmentError(a.code);
  const doc = findEntry(zipEntries(b), "word/document.xml")!;
  const xml = new TextDecoder().decode(readEntry(b, doc, MAX_ENTRY_BYTES));
  const lines: string[] = [];
  for (const para of xml.split("</w:p>")) {
    // eslint-disable-next-line no-control-regex
    const t = [...para.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].map((m) => decodeEntities(m[1]!)).join("").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ").trim();
    if (t) lines.push(t);
  }
  return lines.join("\n").slice(0, MAX_DOCX_CHARS);
}
