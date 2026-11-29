// What may enter the outbox (ADR 0007 T18): only fields the app rendered. Titles lose links, control characters and anything that
// looks like our own marker, and are capped; descriptions are a fixed template that ends with the idempotency marker.
import { scrubLinks } from "../../triage/domain/triage";

export const TITLE_MAX = 80;
export const MARKER_PREFIX = "[parent-os:";
export const markerOf = (idemKey: string): string => `${MARKER_PREFIX}key=${idemKey}]`;

/** Control characters (C0, DEL, C1) and line/paragraph separators become spaces. */
const CONTROL = new RegExp("[\\u0000-\\u001f\\u007f-\\u009f\\u2028\\u2029]", "g");
const MARKER_RE = /\[parent-os:/gi;

export function sanitiseTitle(raw: string, max = TITLE_MAX): string {
  let s = scrubLinks(String(raw).slice(0, 400)).replace(CONTROL, " ");
  for (let prev = ""; prev !== s;) { prev = s; s = s.replace(MARKER_RE, ""); } // loop: "[parent-[parent-os:os:" must not re-form a marker
  s = s.replace(/\s{2,}/g, " ").trim();
  return s.length > max ? s.slice(0, max).trimEnd() : s;
}

/** Fixed description template: the link text plus the marker as the last line. */
export function describeEvent(appUrl: string, idemKey: string): string {
  const link = appUrl ? `Bekijk in Parent OS: ${appUrl.replace(CONTROL, "")}` : "Bekijk in Parent OS";
  return `${link}\n${markerOf(idemKey)}`;
}
