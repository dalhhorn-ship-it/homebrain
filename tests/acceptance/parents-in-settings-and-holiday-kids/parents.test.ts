// HC-46 (PRD parents-in-settings-and-holiday-kids, A1-A10 = c1-c10): the Ouders settings and what mail, invites and sign-in do with them.
// The suite numbers criteria A1..A10 as c1..c10 and B1..B4 as c11..c14 (the acceptance tool reads c<N> from test names). Routes and shapes: CONTRACT.md.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { signIn } from "../hc-phase1-foundation/helpers";
import { FakeCalendar, FakeGmail, runDelivery } from "../hc-connectors-delivery/fakes";
import { A, B, MAIL_DAY, addrs, claimItems, eventsOf, fam, mailTo, parentsResponse, publish, putParent, readParents, runDigest, runInvites, runWeekmail, seedCards, seedKinds, setParent, setup, snapshot } from "./helpers";

const DUTCH = /e-?mail|ongeldig|ouder|dubbel|gebruik/i;
const content = async (s: Awaited<ReturnType<typeof setup>>) => { await seedKinds(s, "M", MAIL_DAY, ["L"], ["test"]); await seedCards(s, "C", MAIL_DAY); };

describe("HC-46 invites read the active parents", () => {
  it("c1: A1 with Dan active and the partner off, a planned Family event has exactly Dan's address as attendee", async () => {
    const s = await setup();
    await setParent(s, { owner: "Partner", active: false });
    await s.store.createDate(fam("Schoolreisje Zuid", "2026-12-11"));
    await publish(s);
    const ev = eventsOf(s, "Schoolreisje Zuid");
    expect(ev, "the event is planned").toHaveLength(1);
    expect(addrs(ev[0])).toEqual([A]);
  });

  it("c2: A2 with both active both are attendees; switching off the last active parent is rejected and changes nothing", async () => {
    const s = await setup();
    await readParents(s);
    await s.store.createDate(fam("Schoolreisje Zuid", "2026-12-11"));
    await publish(s);
    expect(addrs(eventsOf(s, "Schoolreisje Zuid")[0])).toEqual([A, B]);
    await setParent(s, { owner: "Partner", active: false });
    const before = snapshot((await readParents(s)).parents);
    const r = await putParent(s, s.cookieA, { owner: "Dan", active: false });
    expect(r.status).toBe(400);
    expect(snapshot((await readParents(s)).parents)).toBe(before);
    const rev = await putParent(s, s.cookieA, { owner: "Partner", active: true });
    expect(rev.status, "control: switching on is fine").toBe(200);
    expect((await putParent(s, s.cookieA, { owner: "Partner", active: false })).status).toBe(200);
    expect((await putParent(s, s.cookieA, { owner: "Dan", active: false })).status, "still rejected").toBe(400);
  });
});

describe("HC-46 mail reads the active parents", () => {
  it("c3: A3 with only Dan active the Sunday digest and the Saturday weekmail queue nothing for the partner and do not error", async () => {
    const s = await setup();
    await setParent(s, { owner: "Partner", active: false });
    await content(s);
    const errors = [...(await runWeekmail(s)), ...(await runDigest(s))];
    expect(errors, "no job error").toEqual([]);
    const to = mailTo(await claimItems(s));
    expect(to.length, "control: mail was queued for Dan").toBeGreaterThan(0);
    expect(to).toContain(A);
    expect(to).not.toContain(B);
  });

  it("c3: with both active the digest goes to both parents (control for the switch)", async () => {
    const s = await setup();
    await readParents(s);
    await content(s);
    expect(await runDigest(s)).toEqual([]);
    const to = mailTo(await claimItems(s));
    expect(to).toContain(A);
    expect(to).toContain(B);
  });
});

describe("HC-46 validation", () => {
  it("c4: A4 an invalid email (no @, spaces, empty) is rejected with a Dutch message and nothing changes", async () => {
    const s = await setup();
    const before = snapshot((await readParents(s)).parents);
    for (const email of ["partner.example.test", "pa rtner@example.test", " ", "", "a b@c.d"]) {
      const r = await putParent(s, s.cookieA, { owner: "Partner", email });
      expect(r.status, JSON.stringify(email)).toBe(400);
      const msg = String(((await r.json().catch(() => ({}))) as any).message ?? "");
      expect(msg, `Dutch message for ${JSON.stringify(email)}`).toMatch(DUTCH);
    }
    const r = await readParents(s);
    expect(snapshot(r.parents)).toBe(before);
    expect(r.audit, "a rejected change writes no audit entry").toHaveLength(0);
    expect((await putParent(s, s.cookieA, { owner: "Partner", email: "nieuw@example.test" })).status, "control: a valid address is accepted").toBe(200);
  });

  it("c4: A4 a third parent cannot be added", async () => {
    const s = await setup();
    const before = snapshot((await readParents(s)).parents);
    const r = await putParent(s, s.cookieA, { owner: "Derde", email: "derde@example.test", active: true });
    expect(r.status).toBe(400);
    expect(String(((await r.json().catch(() => ({}))) as any).message ?? "")).toMatch(DUTCH);
    expect(snapshot((await readParents(s)).parents)).toBe(before);
    expect((await readParents(s)).parents).toHaveLength(2);
  });

  it("c4: A4 two equal addresses (case-insensitive) are rejected", async () => {
    const s = await setup();
    const before = snapshot((await readParents(s)).parents);
    for (const email of [A, A.toUpperCase(), ` ${A.toUpperCase()} `]) {
      const r = await putParent(s, s.cookieA, { owner: "Partner", email });
      expect(r.status, email).toBe(400);
      expect(String(((await r.json().catch(() => ({}))) as any).message ?? "")).toMatch(DUTCH);
    }
    expect(snapshot((await readParents(s)).parents)).toBe(before);
  });

  it("c4: the Ouders settings need a signed-in parent (401 otherwise, nothing stored)", async () => {
    const s = await setup();
    const before = snapshot((await readParents(s)).parents);
    expect((await parentsResponse(s, undefined)).status).toBe(401);
    expect((await putParent(s, undefined, { owner: "Partner", active: false })).status).toBe(401);
    expect(snapshot((await readParents(s)).parents)).toBe(before);
  });
});

describe("HC-46 audit", () => {
  it("c5: A5 a toggle and an address change each log time, parent, old and new value, by whom, and appear in the audit list", async () => {
    const s = await setup("2026-11-29T10:00:00+01:00");
    await readParents(s);
    s.at("2026-11-29T11:30:00+01:00");
    await setParent(s, { owner: "Partner", active: false }, s.cookieA);
    s.at("2026-11-29T12:45:00+01:00");
    await setParent(s, { owner: "Partner", email: "nieuw@example.test" }, s.cookieB);
    const { audit } = await readParents(s);
    const tgl = audit.find((e) => e.field === "active");
    const adr = audit.find((e) => e.field === "email");
    expect(tgl, "toggle entry").toBeTruthy();
    expect(adr, "address entry").toBeTruthy();
    expect(tgl).toMatchObject({ parent: "Partner", old: true, new: false, by: "Dan" });
    expect(Date.parse(tgl!.at)).toBe(Date.parse("2026-11-29T11:30:00+01:00"));
    expect(adr).toMatchObject({ parent: "Partner", old: B, new: "nieuw@example.test", by: "Partner" });
    expect(Date.parse(adr!.at)).toBe(Date.parse("2026-11-29T12:45:00+01:00"));
    expect(audit).toHaveLength(2);
  });
});

describe("HC-46 queued outbox items are re-checked at claim", () => {
  it("c6: A6 an invite queued with the partner as attendee no longer has the partner once the partner is switched off before claim; the event is kept", async () => {
    const s = await setup();
    await readParents(s);
    await s.store.createDate(fam("Schoolreisje Zuid", "2026-12-11"));
    expect(await runInvites(s)).toEqual([]);
    await setParent(s, { owner: "Partner", active: false });
    const events = (await claimItems(s)).filter((i) => /^event\./.test(i.op));
    expect(events.length, "the event item is still claimed").toBeGreaterThan(0);
    for (const e of events) {
      expect(addrs(e.payload), JSON.stringify(e.op)).toEqual([A]);
    }
  });

  it("c6: A6 a mail queued to the partner is not sent after the partner is switched off (claim does not return it)", async () => {
    const s = await setup();
    await readParents(s);
    await content(s);
    expect(await runDigest(s)).toEqual([]);
    await setParent(s, { owner: "Partner", active: false });
    const to = mailTo(await claimItems(s));
    expect(to, "control: Dan's mail is still claimed").toContain(A);
    expect(to).not.toContain(B);
  });
});

describe("HC-46 seed from env PARENTS", () => {
  it("c7: A7 the first read seeds both parents from PARENTS once; later PARENTS edits do not change them", async () => {
    const s = await setup();
    const first = (await readParents(s)).parents;
    expect(first.map((p) => [p.owner, p.email, p.active]).sort()).toEqual([["Dan", A, true], ["Partner", B, true]]);
    await setParent(s, { owner: "Partner", email: "partner@example.test" });
    (s.t.env as any).PARENTS = JSON.stringify([{ email: A, owner: "Dan" }, { email: "placeholder@example.org", owner: "Partner" }]);
    const later = (await readParents(s)).parents;
    expect(later.find((p) => p.owner === "Partner")!.email).toBe("partner@example.test");
    expect(later.find((p) => p.owner === "Dan")!.email).toBe(A);
    expect(later).toHaveLength(2);
    // seeded once: an edit of PARENTS that adds an address changes nothing either
    (s.t.env as any).PARENTS = JSON.stringify([{ email: A, owner: "Dan" }]);
    expect((await readParents(s)).parents).toHaveLength(2);
  });
});

describe("HC-46 fail closed", () => {
  it("c8: A8 when the settings list is unreadable, digest, weekmail and invites send nothing and report an error", async () => {
    const s = await setup();
    await readParents(s); // seeds; also the first line that fails before the feature exists
    await s.t.db.prepare("DROP TABLE parents").run();
    await content(s);
    await s.store.createDate(fam("Schoolreisje Zuid", "2026-12-11"));
    const inv = await runInvites(s);
    const wk = await runWeekmail(s);
    const dg = await runDigest(s);
    expect(inv.length, "invites report an error").toBeGreaterThan(0);
    expect(wk.length, "weekmail reports an error").toBeGreaterThan(0);
    expect(dg.length, "digest reports an error").toBeGreaterThan(0);
    const items = await claimItems(s);
    expect(items, "nothing queued").toHaveLength(0);
    expect(eventsOf(s, "Schoolreisje Zuid")).toHaveLength(0);
  });
});

describe("HC-46 sign-in is not touched", () => {
  it("c9: A9 a person not on the sign-in allowlist, switched on in Settings, still cannot sign in", async () => {
    const s = await setup();
    const stranger = "stranger@example.test";
    await setParent(s, { owner: "Partner", active: false });
    await setParent(s, { owner: "Partner", email: stranger });
    await setParent(s, { owner: "Partner", active: true });
    expect((await readParents(s)).parents.find((p) => p.owner === "Partner")).toMatchObject({ email: stranger, active: true });
    const cookie = await signIn(s.t, stranger);
    const r = await parentsResponse(s, cookie || undefined);
    expect([401, 403], "stranger is refused").toContain(r.status);
    expect((await s.t.request("/api/app/views/overview", { headers: s.hdr(cookie || undefined) })).status).toBeGreaterThanOrEqual(401);
    expect((await parentsResponse(s, s.cookieA)).status, "control: Dan still signs in").toBe(200);
  });
});

describe("HC-46 config.json recipients stays a second allowlist", () => {
  it("c10: A10 a mail to an active parent whose address is not in config.json recipients is refused by the run; the other parent's mail goes out", async () => {
    const s = await setup();
    await readParents(s);
    await content(s);
    expect(await runDigest(s)).toEqual([]);
    const gmail = new FakeGmail();
    const run = await runDelivery(s.t, { calendar: new FakeCalendar(), gmail, allowedTo: [A] });
    const bAck = run.acks.find((a) => a.item.op === "mail.send" && a.item.payload.to === B);
    expect(bAck, "a mail to the partner was claimed").toBeTruthy();
    expect(bAck!.sent).toMatchObject({ result: "failed", code: "not_allowlisted" });
    expect(gmail.sent.map((m) => m.to)).toContain(A);
    expect(gmail.sent.map((m) => m.to)).not.toContain(B);
    // the run contract keeps the list: PROMPT.md rule and a non-empty recipients list in config.json
    const prompt = readFileSync("automation/delivery/PROMPT.md", "utf8");
    expect(prompt).toMatch(/send only to an address in `config\.json` `recipients`/);
    expect(prompt).toContain("not_allowlisted");
    const cfg = JSON.parse(readFileSync("automation/delivery/config.json", "utf8"));
    expect(Array.isArray(cfg.recipients) && cfg.recipients.length > 0 && cfg.recipients.every((x: unknown) => typeof x === "string" && x.includes("@"))).toBe(true);
  });
});
