// HC-56 / ADR 0021 (D3): SQL injection guard. Every value reaches SQL through a bound `?`; this test fails the build when
// non-test code in src/ builds SQL text from anything else. It scans the source with a small tokenizer (comments, strings,
// regex literals and nested template literals), not with a grep, so multi-line templates and helper callers are covered.
//
// R1  first argument of every `prepare(` call (with or without a receiver) and of every `.exec(` call on any receiver: a string
//     literal, a template literal, or text listed in SQL_HELPERS (the helpers that pass a `sql` parameter on). Calls of the helpers
//     defined in the same file with a `sql` parameter (one/many/run/all/del/recent ...) are held to the same rule for their SQL
//     argument (a leading `db,` is skipped). A template literal there may only interpolate SQL_SAFE_INTERPOLATIONS.
//     `.exec(` on a regex (literal, `new RegExp(...)`, or a receiver listed in REGEX_RECEIVERS) is not SQL.
// R2  any template literal that holds an SQL keyword pair (any letter case) and has `${...}` may only interpolate
//     SQL_SAFE_INTERPOLATIONS, wherever it sits (this is what covers the callers of the helpers).
// R3  `+` concatenation where ANY operand literal holds an SQL keyword (any letter case) fails. No allowlist.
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

/** Receivers of `.exec(` that are regular expressions, not databases. */
export const REGEX_RECEIVERS: { file: string; receiver: string; why: string }[] = [
  { file: "features/plan/domain/quick-parse.ts", receiver: "re", why: "a RegExp variable" },
  { file: "features/uitjes/domain/ideas.ts", receiver: "ISO", why: "a RegExp constant" },
  { file: "features/uitjes/domain/ideas.ts", receiver: "DUTCH", why: "a RegExp constant" },
  { file: "features/uitjes/domain/markdown.ts", receiver: "H", why: "a RegExp constant" },
  { file: "features/uitjes/domain/markdown.ts", receiver: "UL", why: "a RegExp constant" },
  { file: "features/uitjes/domain/markdown.ts", receiver: "OL", why: "a RegExp constant" },
  { file: "features/backfill/domain/eml.ts", receiver: "new RegExp(...)", why: "a RegExp built in place" },
];

const KEYWORD_A = /\b(SELECT|INSERT|UPDATE|DELETE|REPLACE|CREATE|DROP|ALTER|PRAGMA)\b/i;
const KEYWORD_B = /\b(FROM|INTO|SET|WHERE|TABLE)\b/i;
const looksLikeSql = (s: string) => KEYWORD_A.test(s) && KEYWORD_B.test(s);
// a single keyword counts when written in capitals (SQL style); in lowercase it needs its partner (prose and HTML say "from", "set", "<table")
const hasKeyword = (s: string) => looksLikeSql(s) || /\b(SELECT|INSERT|UPDATE|DELETE|REPLACE|CREATE|DROP|ALTER|PRAGMA|FROM|INTO|SET|WHERE|TABLE)\b/.test(s);
const norm = (s: string) => s.replace(/\s+/g, " ").trim();

interface Tpl { statics: string; exprs: string[]; direct: boolean; joined: boolean }
interface Call { arg: string; literal: boolean; exec?: string } // exec: receiver text of a .exec( call
interface Lit { text: string; joined: boolean }
interface Scan { templates: Tpl[]; literals: Lit[]; calls: Call[] }

const REGEX_PREV = new Set(["", "(", ",", "=", ":", "[", "!", "&", "|", "?", "{", "}", ";", "+", "-", "*", "%", "<", ">", "~", "^"]);
const REGEX_WORDS = new Set(["return", "typeof", "case", "in", "of", "delete", "void", "throw", "new", "else", "do"]);

/** Tokenises TypeScript just enough to find template literals, string literals and prepare/exec calls. */
export function scan(src: string): Scan {
  const out: Scan = { templates: [], literals: [], calls: [] };
  const n = src.length;
  // helpers defined in this file with a `sql` parameter: calls of them are SQL sinks too
  const helpers = new Set<string>();
  for (const m of src.matchAll(/(?:const|function)\s+([\w$]+)\b[^=;{]*?(?:=\s*(?:async\s*)?)?(?:<[^>]*>)?\s*\(([^)]*)\)/g)) if (/\bsql\s*:/.test(m[2]!)) helpers.add(m[1]!);
  let regexEnd = -1;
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
    regexEnd = i;
  }
  /** Receiver of the `.method(` whose name starts at `s`: "" for a regex literal, else its text. */
  function receiver(s: number): string | null {
    let j = s - 1; while (j >= 0 && /\s/.test(src[j]!)) j--; // at the "."
    j--; while (j >= 0 && /\s/.test(src[j]!)) j--;
    if (j + 1 === regexEnd) return null;
    if (src[j] === ")") {
      let d = 0; for (; j >= 0; j--) { if (src[j] === ")") d++; else if (src[j] === "(" && --d === 0) break; }
      return /new\s+RegExp\s*$/.test(src.slice(Math.max(0, j - 12), j)) ? "new RegExp(...)" : "(...)";
    }
    const e = j + 1; while (j >= 0 && /[\w$]/.test(src[j]!)) j--;
    return src.slice(j + 1, e);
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
        const dot = prevSig(s) === ".";
        const open = src[i] === "(";
        const isDecl = open && /^\(\s*[\w$]+\??\s*:/.test(src.slice(i, i + 80)); // method or interface declaration: prepare(sql: string)
        const prevW = /(?:^|[^\w$.])(function|new)\s+$/.test(src.slice(Math.max(0, s - 12), s));
        if (open && !isDecl && !prevW && (word === "prepare" || (word === "exec" && dot) || (!dot && helpers.has(word)))) {
          if (word === "exec") { const r = receiver(s); if (r === null) { depth++; continue; } call(r); }
          else call(undefined, !dot && helpers.has(word));
          depth++;
        }
        continue;
      }
      if ("([{".includes(c)) depth++;
      else if (")]}".includes(c)) depth--;
      prev = c; i++;
    }
  }
  /** At "(" of a prepare/exec call: classify the first argument, leave i at its end (the , or ) after it). */
  function call(exec?: string, skipDb = false) {
    let open = i + 1; i = open;
    const nt = out.templates.length, nl = out.literals.length;
    while (i < n && /\s/.test(src[i]!)) i++;
    if (skipDb) { const m = /^db\s*,\s*/.exec(src.slice(i, i + 20)); if (m) { i += m[0].length; open = i; } }
    const q = src[i];
    if (q === '"' || q === "'" || q === "`") {
      const s = i;
      if (q === "`") template(true); else { const text = str(q); out.literals.push({ text, joined: false }); }
      if ([",", ")"].includes(nextSig(i))) { out.calls.push({ arg: norm(src.slice(s, i)), literal: true, exec }); return; }
      out.templates.length = nt; out.literals.length = nl; i = open; // not a lone literal (e.g. "a" + b): scan it as an expression
    }
    code(",)");
    out.calls.push({ arg: norm(src.slice(open, i)), literal: false, exec });
  }
  code("");
  return out;
}

export interface Finding { rule: string; file: string; text: string }

/** Applies R1-R3 to one file. `used` collects the allowlist entries that matched (for the stale-entry check). */
export function check(file: string, src: string, used: { safe: Set<Safe>; helper: Set<Helper>; regex?: Set<object> } = { safe: new Set(), helper: new Set() }): Finding[] {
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
    const rx = c.exec === undefined ? undefined : REGEX_RECEIVERS.find((r) => r.file === file && r.receiver === c.exec);
    if (rx) { used.regex?.add(rx); continue; }
    const hit = SQL_HELPERS.find((h) => h.file === file && h.arg === c.arg);
    if (hit) used.helper.add(hit); else found.push({ rule: "R1", file, text: `prepare/exec argument is not a literal or a listed helper: ${c.arg.slice(0, 60)}` });
  }
  for (const l of s.literals) if (l.joined && hasKeyword(l.text)) found.push({ rule: "R3", file, text: `SQL text joined with +: ${l.text.slice(0, 60)}` });
  for (const t of s.templates) if (t.joined && hasKeyword(t.statics)) found.push({ rule: "R3", file, text: `SQL text joined with +: ${norm(t.statics).slice(0, 60)}` });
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
    const used = { safe: new Set<Safe>(), helper: new Set<Helper>(), regex: new Set<object>() };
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
    expect(REGEX_RECEIVERS.filter((r) => !used.regex.has(r)).map((r) => `${r.file}: ${r.receiver}`)).toEqual([]);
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
  it("is case-insensitive: lowercase SQL is caught", () => {
    expect(f("const q = `select * from t where a = ${a}`; one(q)")).toEqual(["R2"]);
    expect(f("db.prepare(`Select * From t Where a = ${a}`)")).toEqual(["R1"]);
  });
  it("flags + concatenation when any operand literal holds a keyword", () => {
    expect(f('const q = "SELECT " + cols + " FROM t"')).toEqual(["R3", "R3"]);
    expect(f('const q = cols + " FROM t"')).toEqual(["R3"]);
    expect(f('const q = "select a from t where b = " + b')).toEqual(["R3"]);
    expect(f('const msg = "sent from " + name')).toEqual([]); // lowercase single keyword is prose
    expect(f("const q = `x ${a}` + \" WHERE b\"")).toEqual(["R3"]);
  });
  it("flags .exec( / .prepare( on any receiver and prepare( without a dot", () => {
    expect(f("conn.exec(sqlText)")).toEqual(["R1"]);
    expect(f("this.handle.exec(`DELETE FROM t WHERE a = ${a}`)")).toEqual(["R1"]);
    expect(f("store.raw.prepare(q).all()")).toEqual(["R1"]);
    expect(f("const p = prepare(q)")).toEqual(["R1"]);
    expect(f("class A { prepare(sql: string): S { return 1; } }")).toEqual([]);
  });
  it("does not mistake regex exec for SQL", () => {
    expect(f("const m = /^a(.+)$/.exec(text); const k = new RegExp(`a${b}`, \"i\").exec(text);")).toEqual(["R1"]); // only the unlisted new RegExp
    expect(f("const m = /^a(.+)$/.exec(text)")).toEqual([]);
  });
  it("flags helper calls (defined with a sql parameter) with non-literal SQL", () => {
    const def = "const one = (sql: string, ...v: unknown[]) => db.prepare(sql).bind(...v);\n";
    expect(f(def + "one(q, 1)").filter((r) => r === "R1")).toHaveLength(2); // the prepare(sql) inside and the call
    expect(f(def + 'one("SELECT 1 FROM t WHERE a = ?", 1)')).toEqual(["R1"]); // only prepare(sql) inside
    expect(f(def + "one(`SELECT 1 FROM t WHERE a = ${a}`)").length).toBeGreaterThan(1);
    const all = "const all = (db: Db, sql: string) => db.prepare(sql).all();\n";
    expect(f(all + "all(db, sqlText)")).toHaveLength(2);
    expect(f(all + 'all(db, "SELECT 1 FROM t")')).toHaveLength(1);
  });
  it("accepts a nested template only through an allowlisted outer expression", () => {
    expect(check("core/store.ts", "db.prepare(`UPDATE cards SET ${cols.map(([c]) => `${c} = ?`).join(\", \")} WHERE id = ?`)")).toEqual([]);
  });
});
