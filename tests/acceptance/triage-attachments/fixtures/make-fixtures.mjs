// Generates the binary fixtures for the triage-attachments acceptance tests into the directory given as argv[2].
// Nothing is committed as a binary (T13): all content is synthetic text written here. Node built-ins only.
import { deflateRawSync, deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const out = process.argv[2];
if (!out) throw new Error("usage: make-fixtures.mjs <dir>");
mkdirSync(out, { recursive: true });
const put = (name, data) => writeFileSync(join(out, name), data);

const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

/** A zip with deflated entries: [{name, data: Buffer}] */
function zip(entries) {
  const locals = []; const centrals = []; let offset = 0;
  for (const e of entries) {
    const name = Buffer.from(e.name); const raw = Buffer.from(e.data); const def = deflateRawSync(raw); const crc = crc32(raw);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0, 6); lh.writeUInt16LE(8, 8);
    lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(def.length, 18); lh.writeUInt32LE(raw.length, 22); lh.writeUInt16LE(name.length, 26);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(8, 10);
    ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(def.length, 20); ch.writeUInt32LE(raw.length, 24); ch.writeUInt16LE(name.length, 28); ch.writeUInt32LE(offset, 42);
    locals.push(lh, name, def); centrals.push(ch, name); offset += 30 + name.length + def.length;
  }
  const cd = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22); eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(entries.length, 8); eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cd.length, 12); eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, eocd]);
}

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const CT = (main) => `<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/word/document.xml" ContentType="${main}"/></Types>`;
const DOCX_CT = "application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml";
const DOCM_CT = "application/vnd.ms-word.document.macroEnabled.main+xml";
const body = (paras) => `<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paras.map((p) => `<w:p><w:r><w:t>${p}</w:t></w:r></w:p>`).join("")}</w:body></w:document>`;
const docx = (paras, extra = [], ct = DOCX_CT) => zip([{ name: "[Content_Types].xml", data: CT(ct) }, { name: "word/document.xml", data: body(paras) }, ...extra]);

put("letter.docx", docx(["Klassenbrief 5", "Toets Topografie Drenthe op 14 december", "Gym & zwemmen: neem een handdoek mee"].map(esc)));
// Entities are written escaped (as Word does); a plain "<" must come out as "<".
put("entities.docx", docx(["Kosten: 5 &amp; 6 euro", "1 &lt; 2", "Zeg &quot;hoi&quot;"]));
put("sql.docx", docx(["'); DROP TABLE dates; --"]));
put("embedded.docx", docx(["Zichtbare tekst"], [{ name: "word/embeddings/oleObject1.bin", data: "GEHEIM-IN-EMBEDDED-OBJECT" }]));
put("macro.docm", docx(["Tekst"], [{ name: "word/vbaProject.bin", data: "binary-macro" }], DOCM_CT));
put("macro-ct.docx", docx(["Tekst"], [], DOCM_CT)); // macroEnabled content type, even without vbaProject.bin
put("bomb.docx", zip([{ name: "[Content_Types].xml", data: CT(DOCX_CT) }, { name: "word/document.xml", data: Buffer.concat([Buffer.from(`<w:document><w:body><w:p><w:r><w:t>`), Buffer.alloc(40 * 1024 * 1024, 0x61), Buffer.from(`</w:t></w:r></w:p></w:body></w:document>`)]) }]));
put("longtext.docx", docx(["x".repeat(200_000)]));
put("legacy.doc", Buffer.concat([Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]), Buffer.alloc(2048)]));

/** A PDF with n pages, valid xref. `encrypted` adds /Encrypt to the trailer. `pad` adds trailing comment bytes (size tests). */
function pdf(n, text, encrypted, pad) {
  const objs = [];
  objs.push("<< /Type /Catalog /Pages 2 0 R >>");
  objs.push(`<< /Type /Pages /Count ${n} /Kids [${Array.from({ length: n }, (_, i) => `${4 + i * 2} 0 R`).join(" ")}] >>`);
  objs.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  for (let i = 0; i < n; i++) {
    const stream = `BT /F1 12 Tf 72 720 Td (${text} p${i + 1}) Tj ET`;
    objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + i * 2} 0 R >>`);
    objs.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  }
  let s = "%PDF-1.4\n"; const offs = [];
  objs.forEach((o, i) => { offs.push(s.length); s += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = s.length;
  s += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("")}`;
  s += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R${encrypted ? " /Encrypt << /Filter /Standard /V 1 /R 2 /O (00000000000000000000000000000000) /U (00000000000000000000000000000000) /P -4 >>" : ""} >>\nstartxref\n${x}\n%%EOF\n`;
  return Buffer.concat([Buffer.from(s, "latin1"), Buffer.from(pad ? "%" + "p".repeat(pad) + "\n" : "")]);
}
put("text.pdf", pdf(1, "Toets Topografie 7 december", false, 0));
put("pages10.pdf", pdf(10, "Blad", false, 0));
put("pages11.pdf", pdf(11, "Blad", false, 0));
put("encrypted.pdf", pdf(1, "Geheim", true, 0));
put("nine-mb.pdf", pdf(1, "Groot", false, 9_000_000));
put("eleven-mib.pdf", pdf(1, "Groot", false, 11 * 1024 * 1024));
put("nineteen-mb.pdf", pdf(1, "Groot", false, 19_000_000));

// 4x4 white PNG, a real file.
const pngChunk = (type, data) => { const t = Buffer.from(type); const l = Buffer.alloc(4); l.writeUInt32BE(data.length); const c = Buffer.alloc(4); c.writeUInt32BE(crc32(Buffer.concat([t, data]))); return Buffer.concat([l, t, data, c]); };
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(4, 0); ihdr.writeUInt32BE(4, 4); ihdr[8] = 8; ihdr[9] = 0;
const rows = Buffer.concat(Array.from({ length: 4 }, () => Buffer.concat([Buffer.from([0]), Buffer.alloc(4, 255)])));
put("pixel.png", Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), pngChunk("IHDR", ihdr), pngChunk("IDAT", deflateSync(rows)), pngChunk("IEND", Buffer.alloc(0))]));

put("random.bin", Buffer.from("dit is geen bestand dat iemand kan lezen ".repeat(20)));
put("empty.bin", Buffer.alloc(0));
