import { describe, expect, it } from "vitest";
import { echoMatches, echoProvided } from "./echo";

const ev = { calendarKey: "family", attendees: ["B@x.test", "a@x.test"] };
describe("echo tripwire", () => {
  it("matches events on calendar key and attendee set (case and order free, strings or {email})", () => {
    expect(echoMatches("event.create", ev, { calendarKey: "family", attendees: ["a@x.test", { email: "b@x.test" }] })).toBe(true);
    expect(echoMatches("event.create", ev, { calendarKey: "work", attendees: ["a@x.test", "b@x.test"] })).toBe(false);
    expect(echoMatches("event.create", ev, { calendarKey: "family", attendees: ["a@x.test"] })).toBe(false);
    expect(echoMatches("event.create", ev, { calendarKey: "family", attendees: ["a@x.test", "b@x.test", "c@x.test"] })).toBe(false);
    expect(echoMatches("event.update", ev, undefined)).toBe(false);
    expect(echoMatches("event.cancel", ev, {})).toBe(false);
  });
  it("matches mail on the recipient only", () => {
    expect(echoMatches("mail.send", { to: "a@x.test" }, { to: " A@x.test " })).toBe(true);
    expect(echoMatches("mail.send", { to: "a@x.test" }, { to: "evil@x.test" })).toBe(false);
    expect(echoMatches("mail.send", { to: "a@x.test" }, {})).toBe(false);
  });
  it("knows whether an echo says anything", () => {
    expect(echoProvided({})).toBe(false);
    expect(echoProvided(undefined)).toBe(false);
    expect(echoProvided({ to: "a@x.test" })).toBe(true);
  });
});
