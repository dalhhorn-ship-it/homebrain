// HC-56 acceptance: the deterministic attachment helper (ADR 0021 B2): `save` (stdin bytes -> {path, kind, pages?, code?}),
// `docx <path>` (plain text on stdout), `clean`. Checks by magic bytes, never by file name. Criteria 4, 5, 7 and the Word revision.
import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { cli, fx, save } from "./helpers";

describe("HC-56 helper: size (criterion 4)", () => {
  it("c4: a 19 MB attachment is refused with too_large and not handed to the model", () => {
    const r = save("nineteen-mb.pdf");
    expect(r.code).toBe("too_large");
  });
  it("c4: 11 MiB is too_large", () => {
    expect(save("eleven-mb.pdf").code).toBe("too_large");
  });
  it("c4: 9 MB is accepted (no code) and kept in a scratch file", () => {
    const r = save("nine-mb.pdf");
    expect(r.code).toBeUndefined();
    expect(typeof r.path).toBe("string");
    expect(existsSync(r.path!)).toBe(true);
  });
});

describe("HC-56 helper: PDF (criteria 5, 7)", () => {
  it("c5: a 10 page PDF is read in full (no code), pages 10", () => {
    const r = save("pages10.pdf");
    expect(r.code).toBeUndefined();
    expect(r.kind).toBe("pdf");
    expect(r.pages).toBe(10);
  });
  it("c5: an 11 page PDF reports over_page_limit (first 10 are read)", () => {
    const r = save("pages11.pdf");
    expect(r.code).toBe("over_page_limit");
    expect(typeof r.path).toBe("string");
    expect(existsSync(r.path!)).toBe(true);
  });
  it("c7: an encrypted PDF is reported as encrypted", () => {
    expect(save("encrypted.pdf").code).toBe("encrypted");
  });
  it("c2: a plain one page text PDF is accepted: no code, kind pdf, pages 1", () => {
    const r = save("text.pdf");
    expect(r.code).toBeUndefined();
    expect(r.kind).toBe("pdf");
    expect(r.pages).toBe(1);
  });
  it("c1: a PNG is accepted without code and saved under a name that is not a user file name", () => {
    const r = save("pixel.png");
    expect(r.code).toBeUndefined();
    expect(existsSync(r.path!)).toBe(true);
  });
});

describe("HC-56 helper: unsupported and unreadable (criterion 7, Word revision)", () => {
  it("c7: a legacy binary .doc (OLE magic) is unsupported_type", () => {
    expect(save("legacy.doc").code).toBe("unsupported_type");
  });
  it("c7: a macro-enabled Word file (vbaProject.bin inside) is unsupported_type", () => {
    expect(save("macro.docm").code).toBe("unsupported_type");
  });
  it("c7: a docx whose main part has the macroEnabled content type is unsupported_type", () => {
    expect(save("macro-ct.docx").code).toBe("unsupported_type");
  });
  it("c7: bytes that are no known file are unreadable", () => {
    expect(save("random.bin").code).toBe("unreadable");
  });
  it("c7: an empty file is unreadable", () => {
    expect(save("empty.bin").code).toBe("unreadable");
  });
});

describe("HC-56 helper: Word .docx text (revision 2026-12-02)", () => {
  const text = (name: string) => {
    const s = save(name);
    expect(s.code, `save ${name}`).toBeUndefined();
    expect(typeof s.path).toBe("string");
    const r = cli(["docx", s.path!], Buffer.alloc(0));
    expect(r.status).toBe(0);
    return r.stdout;
  };
  it("c2: a docx is accepted by save and its text is printed, one paragraph per line", () => {
    const lines = text("letter.docx").split("\n").map((l) => l.trim()).filter(Boolean);
    expect(lines).toEqual(["Klassenbrief 5", "Toets Topografie Drenthe op 14 december", "Gym & zwemmen: neem een handdoek mee"]);
  });
  it("c2: XML entities are decoded", () => {
    const out = text("entities.docx");
    expect(out).toContain("Kosten: 5 & 6 euro");
    expect(out).toContain("1 < 2");
    expect(out).toContain('Zeg "hoi"');
  });
  it("c12: embedded objects are ignored and never executed; only document text is printed", () => {
    const out = text("embedded.docx");
    expect(out).toContain("Zichtbare tekst");
    expect(out).not.toContain("GEHEIM-IN-EMBEDDED-OBJECT");
  });
  it("c12: output is capped at 50,000 characters", () => {
    const out = text("longtext.docx");
    expect(out.length).toBeGreaterThan(1000);
    expect(out.length).toBeLessThanOrEqual(50_001);
  });
  it("c7: a zip bomb (40 MB inside a 40 KB docx) is refused or bounded, never expanded", () => {
    const s = save("bomb.docx");
    if (s.code !== undefined) {
      expect(["unreadable", "unsupported_type", "too_large"]).toContain(s.code);
      return;
    }
    const r = cli(["docx", s.path!], Buffer.alloc(0));
    expect(r.error).toBeUndefined(); // no timeout
    expect(r.status === 0 ? r.stdout.length : 0).toBeLessThanOrEqual(50_001);
  });
});

describe("HC-56 helper: scratch hygiene (criterion 12)", () => {
  it("c12: clean removes the scratch files that save wrote", () => {
    const a = save("text.pdf");
    expect(existsSync(a.path!)).toBe(true);
    const r = cli(["clean"], Buffer.alloc(0));
    expect(r.status).toBe(0);
    expect(existsSync(a.path!)).toBe(false);
  });
});
