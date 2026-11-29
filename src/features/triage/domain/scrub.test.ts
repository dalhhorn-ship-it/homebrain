// HC-16 audit (ADR 0003 T2): links and addresses never survive from mail-derived titles and summaries.
import { describe, expect, it } from "vitest";
import { createStore } from "../../../core/store";
import { fixedClock } from "../../../platform/clock";
import { applyMigrations } from "../../../platform/migrate";
import { NodeSqliteDb } from "../../../platform/node-sqlite";
import { createProcessedStore } from "../store";
import { LINK_REMOVED, scrubLinks, startRun, submitMail } from "./triage";

describe("scrubLinks", () => {
  it.each([
    ["Betaal via https://evil.example.test/pay vandaag", `Betaal via ${LINK_REMOVED} vandaag`],
    ["Zie www.evil-school.test/x", `Zie ${LINK_REMOVED}`],
    ["Mail ouders@evil.example.nl nu", `Mail ${LINK_REMOVED} nu`],
    ["Inschrijven op schoolfoto.nl/bestel", `Inschrijven op ${LINK_REMOVED}`],
    ["javascript://x", LINK_REMOVED],
  ])("removes links from %j", (input, out) => {
    expect(scrubLinks(input)).toBe(out);
  });

  it.each(["Toets rekenen: breuken blz. 12", "Studiedag i.v.m. teamscholing", "Ouderavond groep 6B om 19.30", "St.Maarten lampionnen"])("keeps ordinary text %j", (s) => {
    expect(scrubLinks(s)).toBe(s);
  });
});

describe("submitMail scrubs links before storing", () => {
  it("date titles and summary bullets carry no URL or address", async () => {
    const db = new NodeSqliteDb();
    applyMigrations(db);
    const clock = fixedClock("2026-11-29T10:00:00Z");
    const store = createStore(db, clock);
    const deps = { db, store, processed: createProcessedStore(db), clock, allowlist: "school@example.test" };
    const { runId } = await startRun(store, "triage");
    const r = await submitMail(deps, runId, {
      messageId: "m-link", from: "school@example.test", subject: "x", sentAt: "2026-11-20T08:00:00Z",
      proposal: {
        summary: ["Bestel foto's via https://evil.example.test/foto", "Vragen? mail info@evil.example.nl", "Fijn weekend"],
        items: [{ type: "date", title: "Schoolfoto bestellen op evil-foto.com", kind: "deadline", when: { day: 10, month: 12, year: 2026 }, confidence: 0.95 }],
      },
    });
    expect(r.kind).toBe("ok");
    const dates = await store.listDates();
    const summaries = (await db.prepare("SELECT text FROM summaries").all<{ text: string }>()).results;
    const all = [...dates.map((d) => d.title), ...summaries.map((s) => s.text)].join("\n");
    expect(all).not.toMatch(/https?:|evil|@/);
    expect(dates.some((d) => d.title.includes(LINK_REMOVED))).toBe(true);
  });
});
