// Group-name normalisation: "Groep 6B", "6B", "groep 1/2B" all compare equal.
export function normaliseGroup(name: string): string {
  return name.toLowerCase().replace(/^\s*groep\s*/u, "").replace(/\s+/g, "");
}
