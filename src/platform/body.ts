// Size-capped JSON body reader for the app zone (TD-016): bodies over the cap are refused before parsing.
import type { Context } from "hono";

export const APP_MAX_BODY_BYTES = 64 * 1024;

export class BodyTooLarge extends Error {}

/** Parsed JSON body, null when empty or malformed; throws BodyTooLarge over `max` bytes (app.onError answers 413). */
export async function readJsonCapped(c: Context, max = APP_MAX_BODY_BYTES): Promise<unknown> {
  if (Number(c.req.header("Content-Length") ?? 0) > max) throw new BodyTooLarge();
  const buf = await c.req.arrayBuffer();
  if (buf.byteLength > max) throw new BodyTooLarge();
  try { return JSON.parse(new TextDecoder().decode(buf)); } catch { return null; }
}
