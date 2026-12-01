// Group-name normalisation: "Groep 6B", "6B", "groep 1/2B" all compare equal.
export function normaliseGroup(name: string): string {
  return name.toLowerCase().replace(/^\s*groep\s*/u, "").replace(/\s+/g, "");
}

/** HC-54: the one known group whose normalised name starts with the normalised tag ("groep 6" -> "Groep 6B"), else null.
 *  Two or more candidates stay ambiguous (null). The caller tries the exact match first. */
export function prefixGroup(tag: string, names: string[]): string | null {
  const key = normaliseGroup(tag);
  if (!key) return null;
  const hits = names.filter((n) => normaliseGroup(n).startsWith(key));
  return hits.length === 1 ? hits[0]! : null;
}
