// Safe logger (ADR 0003 T12): ids, counts, status and error codes only. Bodies, subjects, titles and
// addresses can never be logged because unknown field names are dropped and strings are short-capped.
export type LogValue = string | number | boolean;
const ALLOWED = /^(id|code|status|count|ms|method|path|[a-z]+(Id|Count|Code|Ms))$/;
const MAX = 64;

export function safeFields(fields: Record<string, unknown>): Record<string, LogValue> {
  const out: Record<string, LogValue> = {};
  for (const [k, v] of Object.entries(fields)) {
    if (!ALLOWED.test(k)) continue;
    if (typeof v === "number" || typeof v === "boolean") out[k] = v;
    else if (typeof v === "string") out[k] = v.slice(0, MAX);
  }
  return out;
}

export interface Logger { info(event: string, fields?: Record<string, unknown>): void; error(event: string, fields?: Record<string, unknown>): void }

export function createLogger(sink: (line: string) => void = (l) => console.log(l)): Logger {
  const emit = (level: string, event: string, fields: Record<string, unknown> = {}) =>
    sink(JSON.stringify({ level, event: event.slice(0, MAX), ...safeFields(fields) }));
  return { info: (e, f) => emit("info", e, f), error: (e, f) => emit("error", e, f) };
}
