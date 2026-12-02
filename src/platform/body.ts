// Size-capped JSON body reader for the app zone (TD-016): bodies over the cap are refused before parsing.
import type { Context } from "hono";

export const APP_MAX_BODY_BYTES = 64 * 1024;

export class BodyTooLarge extends Error {}

/** Parsed JSON body, null when empty or malformed; throws BodyTooLarge over `max` bytes (app.onError answers 413). */
export async function readJsonCapped(c: Context, max = APP_MAX_BODY_BYTES): Promise<unknown> {
  return readJsonStreamed(c.req.raw, max);
}

/** Same as readJsonCapped for a bare Request (delivery/automation/wall zones): streams and stops at `max` bytes. */
export async function readJsonStreamed(req: Request, max: number): Promise<unknown> {
  if (Number(req.headers.get("Content-Length") ?? 0) > max) throw new BodyTooLarge();
  // Stream and stop at the cap, so a chunked body without Content-Length is never buffered past `max` (review 2026-11-30).
  const reader = req.body?.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  if (reader) {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > max) { await reader.cancel().catch(() => {}); throw new BodyTooLarge(); }
      chunks.push(value);
    }
  }
  const buf = new Uint8Array(size);
  let at = 0;
  for (const ch of chunks) { buf.set(ch, at); at += ch.byteLength; }
  try { return JSON.parse(new TextDecoder().decode(buf)); } catch { return null; }
}
