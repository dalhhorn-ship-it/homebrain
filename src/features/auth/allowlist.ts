// Parent allowlist from the PARENTS secret. Fails closed: missing, empty or malformed config allows nobody.
import { z } from "zod";

export interface Parent { email: string; owner: "Dan" | "Partner" }

const Schema = z.array(z.object({ email: z.string().min(3), owner: z.enum(["Dan", "Partner"]) }));

export function parseParents(raw: string | undefined): Parent[] {
  if (!raw) return [];
  try {
    const r = Schema.safeParse(JSON.parse(raw));
    return r.success ? r.data.map((p) => ({ email: p.email.trim().toLowerCase(), owner: p.owner })) : [];
  } catch {
    return [];
  }
}

export function findParent(raw: string | undefined, email: string | null | undefined): Parent | null {
  if (!email) return null;
  const e = email.trim().toLowerCase();
  return parseParents(raw).find((p) => p.email === e) ?? null;
}
