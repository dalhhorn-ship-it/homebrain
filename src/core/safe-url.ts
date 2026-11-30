// Link safety shared by the Uitjes brief, event notes and the calendar description (ADR 0015): only http/https ever becomes a link.
const unescape = (s: string) => s.replace(/\\([!-/:-@[-`{-~])/g, "$1");

/** The URL if it is a plain http/https URL (no whitespace or markup characters, parses as a URL), else null. */
export function safeHref(u: string): string | null {
  const url = unescape(u.trim());
  if (!/^https?:\/\/[^\s<>"']+$/i.test(url)) return null;
  try { new URL(url); } catch { return null; }
  return url;
}

/** The first URL in free text that `safeHref` accepts (trailing punctuation is not part of it), or null. */
export function firstSafeUrl(text: string): string | null {
  for (const m of text.matchAll(/https?:\/\/[^\s<>"']+/gi)) {
    const href = safeHref(m[0].replace(/[.,;:!?)\]]+$/, ""));
    if (href) return href;
  }
  return null;
}
