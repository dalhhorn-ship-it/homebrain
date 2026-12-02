// HC-56: attachment checks. Fixtures are built in memory from reviewed text (nothing real, ADR 0003 T13).
import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { assess, AttachmentError, docxText, MAX_ATTACHMENT_BYTES, MAX_DOCX_CHARS, MAX_ZIP_ENTRIES, sniff } from "./attachment";

/** Minimal zip writer: central directory plus local headers, deflate or stored. CRC is not checked by the reader. */
function zip(entries: { name: string; data: Uint8Array | string; store?: boolean }[]): Buffer {
  const parts: Buffer[] = [], central: Buffer[] = [];
  let off = 0;
  for (const e of entries) {
    const raw = Buffer.from(e.data), body = e.store ? raw : deflateRawSync(raw), name = Buffer.from(e.name);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(e.store ? 0 : 8, 8); lh.writeUInt32LE(body.length, 18); lh.writeUInt32LE(raw.length, 22); lh.writeUInt16LE(name.length, 26);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(e.store ? 0 : 8, 10); ch.writeUInt32LE(body.length, 20); ch.writeUInt32LE(raw.length, 24); ch.writeUInt16LE(name.length, 28); ch.writeUInt32LE(off, 42);
    parts.push(lh, name, body); central.push(ch, name); off += 30 + name.length + body.length;
  }
  const cd = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...parts, cd, end]);
}
const CT = (main: string) => `<Types><Override PartName="/word/document.xml" ContentType="${main}"/></Types>`;
const DOCX_CT = "application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml";
const body = (paras: string[]) => `<w:document><w:body>${paras.map((p) => `<w:p><w:r><w:t>${p}</w:t></w:r></w:p>`).join("")}</w:body></w:document>`;
const docx = (paras: string[], extra: { name: string; data: string }[] = [], ct = DOCX_CT) =>
  zip([{ name: "[Content_Types].xml", data: CT(ct) }, { name: "word/document.xml", data: body(paras) }, ...extra]);
const pdf = (pages: number, tail = "") => Buffer.from(`%PDF-1.4\n<< /Type /Catalog /Pages 2 0 R >>\n<< /Type /Pages /Count ${pages} >>\n${"<< /Type /Page /Parent 2 0 R >>\n".repeat(pages)}trailer << /Root 1 0 R ${tail}>>\n%%EOF`);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const OLE = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0]);
const HEIC = Buffer.concat([Buffer.alloc(4), Buffer.from("ftypheic")]);
const bombParts = () => [{ name: "[Content_Types].xml", data: CT(DOCX_CT) }, { name: "word/document.xml", data: Buffer.alloc(20 * 1024 * 1024, 0x61) }];

describe("sniff and assess", () => {
  it("recognises types by magic bytes, not by name", () => {
    expect(sniff(pdf(1))).toBe("pdf");
    expect(sniff(PNG)).toBe("png");
    expect(sniff(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe("jpeg");
    expect(sniff(Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(4), Buffer.from("WEBP")]))).toBe("webp");
    expect(sniff(HEIC)).toBe("heic");
    expect(sniff(Buffer.from("GIF89a"))).toBe("gif");
    expect(sniff(OLE)).toBe("doc");
    expect(sniff(Buffer.from("hello"))).toBe("unknown");
  });
  it("images and a PDF within the limits are readable", () => {
    expect(assess(PNG)).toEqual({ kind: "png", ext: "png" });
    expect(assess(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toEqual({ kind: "jpeg", ext: "jpg" });
    expect(assess(pdf(3))).toEqual({ kind: "pdf", ext: "pdf", pages: 3 });
  });
  it("size: 9,000,000 bytes pass, 11 MiB and 19 MB are too_large", () => {
    expect(assess(pdf(1, "%".repeat(9_000_000))).code).toBeUndefined();
    expect(assess(Buffer.concat([PNG, Buffer.alloc(11 * 1024 * 1024)])).code).toBe("too_large");
    expect(assess(Buffer.alloc(19_000_000)).code).toBe("too_large");
    expect(MAX_ATTACHMENT_BYTES).toBe(10 * 1024 * 1024);
  });
  it("PDF: more than 10 pages and /Encrypt are refused; page tree fallback when pages hide in object streams", () => {
    expect(assess(pdf(11))).toMatchObject({ code: "over_page_limit", pages: 11 });
    expect(assess(pdf(10)).code).toBeUndefined();
    expect(assess(pdf(2, "/Encrypt << /V 1 >> ")).code).toBe("encrypted");
    expect(assess(Buffer.from("%PDF-1.5\n<< /Type /Pages /Count 4 >>")).pages).toBe(4);
    expect(assess(Buffer.from("%PDF-1.5\nnothing")).code).toBe("unreadable");
  });
  it("refuses legacy .doc, HEIC, GIF, macro documents and zips that are not Word", () => {
    expect(assess(OLE).code).toBe("unsupported_type");
    expect(assess(HEIC).code).toBe("unsupported_type");
    expect(assess(Buffer.from("GIF89a")).code).toBe("unsupported_type");
    expect(assess(docx(["x"], [{ name: "word/vbaProject.bin", data: "vba" }])).code).toBe("unsupported_type");
    expect(assess(docx(["x"], [], "application/vnd.ms-word.document.macroEnabled.main+xml")).code).toBe("unsupported_type");
    expect(assess(zip([{ name: "other.txt", data: "hi" }])).code).toBe("unsupported_type");
  });
  it("unknown bytes, empty input and a broken zip are unreadable", () => {
    expect(assess(Buffer.from("just some text")).code).toBe("unreadable");
    expect(assess(new Uint8Array()).code).toBe("unreadable");
    expect(assess(Buffer.from([0x50, 0x4b, 0x03, 0x04, 1, 2, 3])).code).toBe("unreadable");
  });
  it("a zip bomb and a zip with too many entries are unreadable", () => {
    const bomb = zip(bombParts());
    expect(bomb.length).toBeLessThan(100_000);
    expect(assess(bomb).code).toBe("unreadable");
    const many = zip(Array.from({ length: MAX_ZIP_ENTRIES + 1 }, (_, i) => ({ name: `f${i}`, data: "x", store: true })));
    expect(assess(many).code).toBe("unreadable");
  });
  it("a lying size in the header does not bypass the inflate cap", () => {
    const z = zip(bombParts());
    const p = z.lastIndexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02])); // the document.xml entry is the last central header
    z.writeUInt32LE(10, p + 24); // claims 10 bytes
    expect(assess(z).code).toBe("unreadable");
  });
});

describe("docxText", () => {
  it("prints one paragraph per line with entities decoded", () => {
    const t = docxText(docx(["Ouderavond op 12 maart", "Tom &amp; Jerry &lt;b&gt; &quot;x&quot; &apos;y&apos; &#233; &#x41;", ""]));
    expect(t).toBe("Ouderavond op 12 maart\nTom & Jerry <b> \"x\" 'y' é A");
  });
  it("joins runs, ignores other parts and tags, strips control characters", () => {
    const xml = `<w:document><w:p><w:r><w:t xml:space="preserve">Hallo </w:t></w:r><w:r><w:tab/><w:t>wereld</w:t></w:r></w:p><w:p><w:t>a\u0001b</w:t></w:p><w:p><w:t>&#0;ok &bogus;</w:t></w:p></w:document>`;
    const out = docxText(zip([{ name: "[Content_Types].xml", data: CT(DOCX_CT) }, { name: "word/document.xml", data: xml }, { name: "word/embeddings/oleObject1.bin", data: "<w:t>SECRET</w:t>" }]));
    expect(out).toBe("Hallo wereld\na b\n&#0;ok &bogus;");
    expect(out).not.toContain("SECRET");
  });
  it("caps the text at 50,000 characters", () => {
    expect(docxText(docx(["a".repeat(30_000), "b".repeat(30_000)])).length).toBe(MAX_DOCX_CHARS);
  });
  it("throws the refusal code for anything assess refuses", () => {
    expect(() => docxText(zip([{ name: "x", data: "y" }]))).toThrow(AttachmentError);
    expect(() => docxText(Buffer.alloc(MAX_ATTACHMENT_BYTES + 1))).toThrow("too_large");
    expect(() => docxText(Buffer.from("nope"))).toThrow("unreadable");
    expect(() => docxText(zip(bombParts()))).toThrow("unreadable");
  });
});
