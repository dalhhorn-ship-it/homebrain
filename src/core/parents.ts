// HC-46 (ADR 0019): parents that receive mail and invites. Stored in D1 (table `parents`), switched on/off in Instellingen.
// Seeded once from env PARENTS when the table is empty; after that the rows win. Fail closed: a table that cannot be read
// (or no rows and no valid PARENTS) throws ParentsUnavailable and the jobs send nothing. Sign-in is NOT read from here.
import { parseParents } from "../features/auth/allowlist";
import type { Env } from "../env";
import type { Db } from "../platform/db";

export interface ParentRow { owner: string; email: string; active: boolean }
export const MAX_PARENTS = 2;
export class ParentsUnavailable extends Error {
  constructor(message = "parents settings missing or unreadable, refusing to send") { super(message); }
}

interface Raw { owner: string; email: string; active: number }
const toRow = (r: Raw): ParentRow => ({ owner: r.owner, email: r.email, active: r.active === 1 });

/** All parent rows (oldest first). Seeds from env PARENTS once, when the table has no rows. Throws ParentsUnavailable when unreadable; may return [] (no rows, no valid PARENTS). */
export async function loadParents(db: Db, env: Pick<Env, "PARENTS">): Promise<ParentRow[]> {
  let rows: Raw[];
  try {
    rows = (await db.prepare("SELECT owner, email, active FROM parents ORDER BY rowid").all<Raw>()).results;
    if (rows.length === 0) {
      const seed = parseParents(env.PARENTS).slice(0, MAX_PARENTS);
      if (seed.length) {
        await db.batch(seed.map((p) => db.prepare("INSERT OR IGNORE INTO parents (owner, email, active, updated_by, updated_at) VALUES (?, ?, 1, 'seed', NULL)").bind(p.owner, p.email)));
        rows = (await db.prepare("SELECT owner, email, active FROM parents ORDER BY rowid").all<Raw>()).results;
      }
    }
  } catch { throw new ParentsUnavailable(); }
  return rows.map(toRow);
}

/** Active parents only (may be empty: then nothing is sent). */
export async function activeParents(db: Db, env: Pick<Env, "PARENTS">): Promise<ParentRow[]> {
  return (await requireParents(db, env)).filter((p) => p.active);
}

/** For the jobs: like loadParents, but no rows at all also fails closed. */
export async function requireParents(db: Db, env: Pick<Env, "PARENTS">): Promise<ParentRow[]> {
  const rows = await loadParents(db, env);
  if (rows.length === 0) throw new ParentsUnavailable("parents settings empty and PARENTS config missing or invalid, refusing to send");
  return rows;
}

/** Basic address check shared by the settings route. */
export const validEmail = (s: string): boolean => /^[^\s@]+@[^\s@]+$/.test(s);
