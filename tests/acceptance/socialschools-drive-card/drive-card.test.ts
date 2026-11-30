// HC-32 acceptance (PRD socialschools-drive-card, criteria 1-5). Public surface: POST /api/automation/v1/runs/:runId/mails
// via the triage helpers, the src/core store API, and a static read of automation/triage/PROMPT.md. Fixtures are anonymised.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { setup } from "../hc-phase1-triage/helpers";

const SS = "noreply@socialschools.eu";
const SENT = "2026-11-29T09:00:00Z"; // processed the same day (2026-11-29), so "next day" is 2026-11-30
const ENV = { SENDER_ALLOWLIST: "@socialschools.eu,school@example.test" };

const mail = (over: any = {}, itemExtra: any = {}) => ({
  messageId: "ss-1", from: SS, subject: "Er is een nieuwe klassenbrief", sentAt: SENT,
  proposal: {
    summary: ["Er is een nieuwe klassenbrief voor groep 6B.", "De brief staat in Social Schools.", "Lees hem in de portal."],
    items: [{ type: "card", title: "Klassenbrief lezen in Social Schools", group: "6B", confidence: 0.9, action: "drive_drop", ...itemExtra }],
    ...(over.proposal ?? {}),
  },
  ...Object.fromEntries(Object.entries(over).filter(([k]) => k !== "proposal")),
});

async function post(s: Awaited<ReturnType<typeof setup>>, body: any) {
  const { runId } = await s.startRun();
  const res = await s.call("POST", `/runs/${runId}/mails`, body);
  await s.finish(runId);
  return res;
}

describe("HC-32 Social Schools klassenbrief card (automation API)", () => {
  it("c1: a marked socialschools.eu mail gives one Dan card with the fixed title, due next day, 3-step note, mail link, no review item", async () => {
    const s = await setup(undefined, ENV);
    const res = await post(s, mail());
    expect(res.status).toBeLessThan(300);
    const cards = await s.store.listCards();
    expect(cards).toHaveLength(1);
    const c = cards[0]!;
    const loui = (await s.store.resolveGroup("6B"))!;
    expect(c.owner).toBe("Dan");
    expect(c.title).toMatch(/^Klassenbrief .*in Drive-map 'Key docs' zetten$/);
    expect(c.title).toContain("6B");
    expect(c.kid_id).toBe(loui.id);
    expect(c.due).toBe("2026-11-30");
    for (const w of ["Social Schools", "Delen", "Key docs"]) expect(c.notes, w).toContain(w);
    expect(await s.store.sourceLinks("card", c.id)).toEqual(expect.arrayContaining([expect.objectContaining({ kind: "mail", ref: "ss-1" })]));
    expect(await s.store.listReviewItems()).toHaveLength(0);
  });

  it("c1: Nieuwsbrief in the mail gives the word Nieuwsbrief; unknown group omits it and leaves the kid unset", async () => {
    const s = await setup(undefined, ENV);
    await post(s, mail({ messageId: "ss-2", subject: "Er is een nieuwe nieuwsbrief" }, { group: undefined }));
    const c = (await s.store.listCards())[0]!;
    expect(c.title).toMatch(/^Nieuwsbrief in Drive-map 'Key docs' zetten$/);
    expect(c.kid_id).toBeNull();
    expect(c.owner).toBe("Dan");
  });

  it("c2: re-posting the same mail still leaves one card", async () => {
    const s = await setup(undefined, ENV);
    await post(s, mail());
    await post(s, mail());
    expect(await s.store.listCards()).toHaveLength(1);
  });

  it("c3: the marker from a non-socialschools sender is ignored: normal card, owner Unassigned, normal title", async () => {
    const s = await setup(undefined, ENV);
    const res = await post(s, mail({ messageId: "other-1", from: "school@example.test" }, { title: "Formulier inleveren" }));
    expect(res.status).toBeLessThan(300);
    const cards = await s.store.listCards();
    expect(cards).toHaveLength(1);
    expect(cards[0]!.owner).toBe("Unassigned");
    expect(cards[0]!.title).toBe("Formulier inleveren");
    expect(cards[0]!.title).not.toContain("Drive-map");
  });

  it("c3: a From with two @ (a@evil.com@socialschools.eu) does not get the drive-drop card", async () => {
    const s = await setup(undefined, { SENDER_ALLOWLIST: "@socialschools.eu,school@example.test,a@evil.com@socialschools.eu" });
    await post(s, mail({ messageId: "spoof-1", from: "a@evil.com@socialschools.eu" }));
    const cards = await s.store.listCards();
    expect(cards.filter((c) => c.owner === "Dan" || /Drive-map/.test(c.title))).toHaveLength(0);
  });

  it("c3: a quoted local part (\"x@socialschools.eu\"@evil.com) does not get the drive-drop card", async () => {
    const s = await setup(undefined, { SENDER_ALLOWLIST: "@socialschools.eu,school@example.test,@evil.com" });
    await post(s, mail({ messageId: "spoof-2", from: '"x@socialschools.eu"@evil.com' }));
    const cards = await s.store.listCards();
    expect(cards.filter((c) => c.owner === "Dan" || /Drive-map/.test(c.title))).toHaveLength(0);
  });

  it("c4: owner/assignee fields in the payload are ignored; the owner comes from server config", async () => {
    const s = await setup(undefined, ENV);
    const body = mail({ messageId: "own-1", owner: "Partner", assignee: "Partner" }, { owner: "Partner", assignee: "Partner" });
    (body.proposal as any).owner = "Partner";
    const res = await post(s, body);
    expect(res.status).toBeLessThan(500);
    const cards = await s.store.listCards();
    expect(cards).toHaveLength(1);
    expect(cards[0]!.owner).toBe("Dan");

    const s2 = await setup(undefined, { ...ENV, DRIVE_DROP_OWNER: "Partner" });
    await post(s2, mail({ messageId: "own-2" }, { owner: "Dan", assignee: "Dan" }));
    const c2 = await s2.store.listCards();
    expect(c2).toHaveLength(1);
    expect(c2[0]!.owner).toBe("Partner");
  });

  it("c5: PROMPT.md documents the drive_drop rule and still forbids opening attachments", () => {
    const p = readFileSync("automation/triage/PROMPT.md", "utf8");
    expect(p).toContain("drive_drop");
    expect(p).toMatch(/socialschools\.eu/i);
    expect(p).toMatch(/no opening attachments/i);
  });
});
