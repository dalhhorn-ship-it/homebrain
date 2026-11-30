// HC-31 acceptance (PRD uitjes-ideas). Public surface only: createTestApp(), POST /api/automation/v1/uitjes (bearer token),
// GET /api/app/uitjes (cookie; the read route is not named in the PRD, see manifest questions), the Meer -> Uitjes screen.
// The POST body shape is not named either: raw text/markdown is tried first, JSON {text} when the app answers 400/415/422.
import { TEST_AUTOMATION_TOKEN, createTestApp } from "../../../src/platform/testing";
import { signIn } from "../hc-phase1-foundation/helpers";

export const NOW = "2026-12-02T10:00:00+01:00";

/** Small anonymised brief in the shape of the real Drive file. */
export const BRIEF = `# Weekend family plans

Updated 28 Nov 2026

## Weather

Saturday dry, Sunday rain from noon.

## Top 3 picks

1. **Zoo Example** [Tickets](https://example.com/x) open 10-17
2. **Museum Sample** [Info](https://museum.example.org/visit?a=1&b=2) free for kids
3. *Pancake Boat* [Menu](http://pancakes.example.net/menu)

## Rain backup

- Indoor pool [Pool](https://pool.example.com/)
- Library story hour
- Movie: _Kid Film_ at [Cinema](https://cinema.example.com/film)
`;
export const MARK = "ZooExampleMARK";

export async function setup(now = NOW) {
  const t = createTestApp({ now });
  const { createStore } = await import("../../../src/core");
  const store = createStore(t.db, t.clock);
  const cookie = await signIn(t, "parent-a@example.test");
  const post = async (text: string, token: string | null = TEST_AUTOMATION_TOKEN) => {
    const auth: Record<string, string> = token === null ? {} : { authorization: `Bearer ${token}` };
    const raw = await t.request("/api/automation/v1/uitjes", { method: "POST", headers: { ...auth, "content-type": "text/markdown" }, body: text });
    if (![400, 415, 422].includes(raw.status) || token === null || token !== TEST_AUTOMATION_TOKEN) return wrap(raw);
    return wrap(await t.request("/api/automation/v1/uitjes", { method: "POST", headers: { ...auth, "content-type": "application/json" }, body: JSON.stringify({ text }) }));
  };
  const get = async () => {
    const res = await t.request("/api/app/uitjes", { headers: { cookie, accept: "application/json" } });
    let json: any = null; let raw = "";
    try { raw = await res.text(); json = JSON.parse(raw); } catch { /* not json */ }
    return { status: res.status, json, raw };
  };
  /** Every row of every table as one string (to look for stored text without naming the table). */
  const dump = async (): Promise<string> => {
    const tables = (await t.db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all<{ name: string }>()).results;
    let out = "";
    for (const { name } of tables) out += JSON.stringify((await t.db.prepare(`SELECT * FROM "${name}"`).all()).results);
    return out;
  };
  return { t, store, cookie, post, get, dump };
}
export type S = Awaited<ReturnType<typeof setup>>;

async function wrap(res: Response) {
  const raw = await res.text();
  let body: any = null; try { body = JSON.parse(raw); } catch { /* not json */ }
  return { status: res.status, body, raw };
}
export const count = (hay: string, needle: string) => hay.split(needle).length - 1;
