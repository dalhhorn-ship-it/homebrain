// HC-56 / ADR 0021 (D3): SQL injection guard. Every value reaches SQL through a bound `?`; this test fails the build when
// non-test code in src/ builds SQL text from anything else. It scans the source with a small tokenizer (comments, strings,
// regex literals and nested template literals), not with a grep, so multi-line templates and helper callers are covered.
//
// R1  first argument of every `prepare(` and `db.exec(` / `raw.exec(` call: a string literal, a template literal, or text listed in
//     SQL_HELPERS (the helpers that pass a `sql` parameter on). A template literal there may only interpolate SQL_SAFE_INTERPOLATIONS.
// R2  any template literal that holds an uppercase SQL keyword pair and has `${...}` may only interpolate SQL_SAFE_INTERPOLATIONS,
//     wherever it sits (this is what covers the callers of the helpers).
// R3  an SQL-keyword string literal joined with `+` fails. No allowlist.
// Entries match whitespace-normalised exact text; an entry that matches nothing fails, so the lists cannot rot.
// .tsx files (UI, client side) may not call `prepare(` at all.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

interface Safe { file: string; expr: string; why: string }
interface Helper { file: string; arg: string; why: string }

/** Interpolations allowed inside SQL text. `file` is relative to src/. Every one is a constant or built from constants only. */
export const SQL_SAFE_INTERPOLATIONS: Safe[] = [
  { file: "core/store.ts", expr: 'cols.join(", ")', why: "column names pushed from string literals in the same function; values go through bound ?" },
  { file: "core/store.ts", expr: 'cols.map(() => "?").join(", ")', why: "only ? marks, one per column" },
  { file: "core/store.ts", expr: 'cols.map(([c]) => `${c} = ?`).join(", ")', why: "column names are string literals of updateCardStatement; each value is bound" },
  { file: "features/delivery/domain/outbox.ts", expr: "marks", why: "? marks, one per op" },
  { file: "features/delivery/domain/outbox.ts", expr: "hide", why: "fixed AND NOT clause with ? marks, one per prefix" },
  { file: "features/settings/server.ts", expr: "AUDIT_LIMIT", why: "numeric module constant (LIMIT cannot be bound portably in the batch)" },
  { file: "features/runs/details.ts", expr: 'type === "summary" ? "COALESCE(group_name, \'Samenvatting\')" : "title"', why: "choice between two literals; type is a literal union from the loop" },
  { file: "features/runs/details.ts", expr: "TABLE[type]", why: "table name from a const map keyed by the literal union date|card|summary" },
  { file: "features/runs/details.ts", expr: "marks", why: "? marks, one per id in the chunk" },
  { file: "features/triage/store.ts", expr: "sets", why: "fixed json_set fragment with ? marks; counter keys are bound and limited to [a-zA-Z]" },
  { file: "features/triage/import.ts", expr: "table", why: "offline emitter: table name from the constant TABLES list" },
  { file: "features/triage/import.ts", expr: "lit(d.dedup_key)", why: "documented exception (ADR 0021): offline emitter, lit() doubles quotes; DROP TABLE round trip in import.test.ts" },
  { file: "features/triage/import.ts", expr: 'cols.map(q).join(", ")', why: "offline emitter: column names from the constant TABLES list" },
  { file: "features/triage/import.ts", expr: 'vals.join(", ")', why: "documented exception (ADR 0021): every value went through lit(); DROP TABLE round trip in import.test.ts" },
];

/** Helpers that hand a non-literal first argument to prepare/exec. `arg` is the exact argument text. */
export const SQL_HELPERS: Helper[] = [
  { file: "core/store.ts", arg: "sql", why: "one/many helpers: callers pass literals, checked by R2 at the call site" },
  { file: "features/plan/domain/plan.ts", arg: "sql", why: "del helper: callers pass literals" },
  { file: "features/runs/details.ts", arg: "sql", why: "all helper: callers pass literals or R2-checked templates" },
  { file: "platform/feature.ts", arg: "sql", why: "recent helper: callers pass literals" },
  { file: "platform/db.ts", arg: "sql", why: "the Db wrapper itself" },
  { file: "platform/node-sqlite.ts", arg: "sql", why: "the Db wrapper itself" },
  { file: "platform/node-sqlite.ts", arg: "this.sql", why: "the Db wrapper itself" },
  { file: "platform/migrate.ts", arg: 'readFileSync(join(dir, file), "utf8")', why: "migration files from the repo, not user data" },
];

const KEYWORD_A = /\b(SELECT|INSERT|UPDATE|DELETE|REPLACE|CREATE|DROP|ALTER|PRAGMA)\b/;
const KEYWORD_B = /\b(FROM|INTO|SET|WHERE|TABLE)\b/;
const looksLikeSql = (s: string) => KEYWORD_A.test(s) && KEYWORD_B.test(s);
const norm = (s: string) => s.replace(/\s+/g, " ").trim();

interface Tpl { statics: string; exprs: string[]; direct: boolean; joined: boolean }
interface Call { arg: string; literal: boolean }
interface Lit { text: string; joined: boolean }
interface Scan { templates: Tpl[]; literals: Lit[]; calls: Call[] }

const REGEX_PREV = new Set(["", "(", ",", "=", ":", "[", "!", "&", "|", "?", "{", "}", ";", "+", "-", "*", "%", "<", ">", "~", "^"]);
const REGEX_WORDS = new Set(["return", "typeof", "case", "in", "of", "delete", "void", "throw", "new", "else", "do"]);

/** Tokenises TypeScript just enough to find template literals, string literals and prepare/exec calls. */
export function scan(src: string): Scan {
  const out: Scan = { templates: [], literals: [], calls: [] };
  const n = src.length;
  let i = 0;
  const nextSig = (from: number): string => { let j = from; while (j < n && /\s/.test(src[j]!)) j++; return src[j] ?? ""; };
  const prevSig = (from: number): string => { let j = from - 1; while (j >= 0 && /\s/.test(src[j]!)) j--; return src[j] ?? ""; };

  function str(q: string): string {
    const s = i; i++;
    while (i < n && src[i] !== q) i += src[i] === "\\" ? 2 : 1;
    i++;
    return src.slice(s + 1, i - 1);
  }
  function regex() {
    i++; let cls = false;
    while (i < n && (src[i] !== "/" || cls)) { if (src[i] === "\\") i++; else if (src[i] === "[") cls = true; else if (src[i] === "]") cls = false; i++; }
    i++;
    while (i < n && /[a-z]/i.test(src[i]!)) i++; // flags
  }
  function template(direct: boolean) {
    const start = i; i++;
    let statics = ""; const exprs: string[] = [];
    while (i < n && src[i] !== "`") {
      if (src[i] === "\\") { statics += src.slice(i, i + 2); i += 2; }
      else if (src[i] === "$" && src[i + 1] === "{") {
        i += 2; const s = i; code("}"); exprs.push(norm(src.slice(s, i))); i++; statics += " ";
      } else statics += src[i++];
    }
    i++;
    out.templates.push({ statics, exprs, direct, joined: prevSig(start) === "+" || nextSig(i) === "+" });
  }
  function code(stops: string) {
    let depth = 0, prev = "", prevWord = "";
    while (i < n) {
      const c = src[i]!;
      if (c === "/" && src[i + 1] === "/") { while (i < n && src[i] !== "\n") i++; continue; }
      if (c === "/" && src[i + 1] === "*") { const e = src.indexOf("*/", i + 2); i = e < 0 ? n : e + 2; continue; }
      if (/\s/.test(c)) { i++; continue; }
      if (depth === 0 && stops.includes(c)) return;
      if (c === '"' || c === "'") { const s = i; const text = str(c); out.literals.push({ text, joined: prevSig(s) === "+" || nextSig(i) === "+" }); prev = '"'; prevWord = ""; continue; }
      if (c === "`") { template(false); prev = "`"; prevWord = ""; continue; }
      if (c === "/" && (REGEX_PREV.has(prev) || REGEX_WORDS.has(prevWord))) { regex(); prev = ")"; prevWord = ""; continue; }
      if (/[A-Za-z_$]/.test(c)) {
        const s = i; while (i < n && /[\w$]/.test(src[i]!)) i++;
        const word = src.slice(s, i);
        prev = "a"; prevWord = word;
        const dot = prevSig(s) === "." ;
        const before = src.slice(Math.max(0, s - 8), s);
        const isCall = src[i] === "(" && dot && (word === "prepare" || (word === "exec" && /(?:^|[^\w$])(?:db|raw)\.$/.test(before)));
        if (isCall) { call(); depth++; }
        continue;
      }
      if ("([{".includes(c)) depth++;
      else if (")]}".includes(c)) depth--;
      prev = c; i++;
    }
  }
  /** At "(" of a prepare/exec call: classify the first argument, leave i at its end (the , or ) after it). */
  function call() {
    const open = i + 1; i = open;
    const nt = out.templates.length, nl = out.literals.length;
    while (i < n && /\s/.test(src[i]!)) i++;
    const q = src[i];
    if (q === '"' || q === "'" || q === "`") {
      const s = i;
      if (q === "`") template(true); else { const text = str(q); out.literals.push({ text, joined: false }); }
      if ([",", ")"].includes(nextSig(i))) { out.calls.push({ arg: norm(src.slice(s, i)), literal: true }); return; }
      out.templates.length = nt; out.literals.length = nl; i = open; // not a lone literal (e.g. "a" + b): scan it as an expression
    }
    code(",)");
    out.calls.push({ arg: norm(src.slice(open, i)), literal: false });
  }
  code("");
  return out;
}

export interface Finding { rule: string; file: string; text: string }

/** Applies R1-R3 to one file. `used` collects the allowlist entries that matched (for the stale-entry check). */
export function check(file: string, src: string, used: { safe: Set<Safe>; helper: Set<Helper> } = { safe: new Set(), helper: new Set() }): Finding[] {
  const found: Finding[] = [];
  const s = scan(src);
  const safeFor = (expr: string) => SQL_SAFE_INTERPOLATIONS.find((e) => e.file === file && e.expr === expr);
  for (const t of s.templates) {
    if (!t.exprs.length || !(t.direct || looksLikeSql(t.statics))) continue;
    for (const e of t.exprs) {
      const hit = safeFor(e);
      if (hit) used.safe.add(hit); else found.push({ rule: t.direct ? "R1" : "R2", file, text: `\${${e}} in SQL: ${norm(t.statics).slice(0, 60)}` });
    }
  }
  for (const c of s.calls) {
    if (c.literal) continue;
    const hit = SQL_HELPERS.find((h) => h.file === file && h.arg === c.arg);
    if (hit) used.helper.add(hit); else found.push({ rule: "R1", file, text: `prepare/exec argument is not a literal or a listed helper: ${c.arg.slice(0, 60)}` });
  }
  for (const l of s.literals) if (l.joined && looksLikeSql(l.text)) found.push({ rule: "R3", file, text: `SQL text joined with +: ${l.text.slice(0, 60)}` });
  for (const t of s.templates) if (t.joined && looksLikeSql(t.statics)) found.push({ rule: "R3", file, text: `SQL text joined with +: ${norm(t.statics).slice(0, 60)}` });
  return found;
}

const SRC = join(dirname(fileURLToPath(import.meta.url)), "..");
function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return name === "generated" ? [] : sources(p);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [p] : [];
  });
}

describe("SQL guard (ADR 0021)", () => {
  it("src/ builds no SQL from interpolated or concatenated text outside the allowlists", () => {
    const used = { safe: new Set<Safe>(), helper: new Set<Helper>() };
    const found: Finding[] = [];
    for (const p of sources(SRC)) {
      const file = relative(SRC, p).split("\\").join("/");
      const src = readFileSync(p, "utf8");
      if (p.endsWith(".tsx")) { if (/\bprepare\(/.test(src)) found.push({ rule: "R1", file, text: "prepare( in a .tsx file" }); continue; }
      found.push(...check(file, src, used));
    }
    expect(found).toEqual([]);
    // the lists cannot rot: every entry still matches, and carries a reason
    expect(SQL_SAFE_INTERPOLATIONS.filter((e) => !used.safe.has(e)).map((e) => `${e.file}: ${e.expr}`)).toEqual([]);
    expect(SQL_HELPERS.filter((h) => !used.helper.has(h)).map((h) => `${h.file}: ${h.arg}`)).toEqual([]);
    for (const e of [...SQL_SAFE_INTERPOLATIONS, ...SQL_HELPERS]) expect(e.why.length).toBeGreaterThan(10);
  });

  it("finds the scanned files (the walk is not empty)", () => {
    expect(sources(SRC).length).toBeGreaterThan(50);
  });
});

describe("SQL guard scanner", () => {
  const f = (code: string) => check("x/y.ts", code).map((x) => x.rule);
  it("accepts bound values and literal SQL", () => {
    expect(f('db.prepare("SELECT * FROM t WHERE id = ?").bind(id)')).toEqual([]);
    expect(f("db.prepare(`SELECT * FROM t\n WHERE id = ?`).bind(id)")).toEqual([]);
  });
  it("flags a ${value} in a template passed to prepare, also across lines and without keywords", () => {
    expect(f("db.prepare(`SELECT * FROM t WHERE id = ${id}`)")).toEqual(["R1"]);
    expect(f("db.prepare(\n  `DELETE FROM t\n WHERE a = '${a}'`,\n)")).toEqual(["R1"]);
    expect(f("db.prepare(`${x}`)")).toEqual(["R1"]);
  });
  it("flags SQL templates built away from prepare (helper callers)", () => {
    expect(f("const q = `UPDATE t SET a = ${v} WHERE id = 1`; one(q)")).toEqual(["R2"]);
  });
  it("flags a non-literal argument and concatenation", () => {
    expect(f("db.prepare(sqlText)")).toEqual(["R1"]);
    expect(f('db.prepare("SELECT * FROM t WHERE a = " + a)')).toContain("R3");
    expect(f('const q = "DELETE FROM t WHERE a = \'" + a + "\'"')).toEqual(["R3"]);
    expect(f("db.exec(readFile(x))")).toEqual(["R1"]);
  });
  it("is not fooled by comments, strings, regexes and ordinary templates", () => {
    expect(f("// db.prepare(`SELECT * FROM t WHERE a = ${a}`)\nconst r = /[`'\"]/.exec(s);")).toEqual([]);
    expect(f("const m = `hello ${name}`; db.prepare(\"SELECT 1 FROM t\")")).toEqual([]);
    expect(f("const t = \"it's `x`\"; db.prepare(\"SELECT 1 FROM t\")")).toEqual([]);
    expect(f("const x = a / b; const y = c / d; db.prepare(`SELECT 1 FROM t WHERE a = ${a}`)")).toEqual(["R1"]);
  });
  it("accepts a nested template only through an allowlisted outer expression", () => {
    expect(check("core/store.ts", "db.prepare(`UPDATE cards SET ${cols.map(([c]) => `${c} = ?`).join(\", \")} WHERE id = ?`)")).toEqual([]);
  });
});
