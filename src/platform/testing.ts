// createTestApp(): the harness for unit and acceptance tests. Offline, in-memory node:sqlite with the real
// migrations, a fixed clock and stand-in adapters. Features extend the stand-ins as their adapters land.
import { features as registered } from "../generated/features.server";
import type { Env } from "../env";
import { createApp } from "./app";
import { fixedClock } from "./clock";
import type { Feature, Standins } from "./feature";
import { applyMigrations } from "./migrate";
import { NodeSqliteDb } from "./node-sqlite";

export type { Standins };

export interface TestAppOptions {
  env?: Partial<Env>;
  now?: string;
  features?: Record<string, Feature>;
  migrate?: boolean;
  /** Registry-provided stand-ins (e.g. HC-4's standinAuth) so tests and adapters share one object. */
  standins?: Partial<Standins>;
}

export const TEST_AUTOMATION_TOKEN = "test-automation-token";

export function createTestApp(opts: TestAppOptions = {}) {
  const db = new NodeSqliteDb();
  if (opts.migrate !== false) applyMigrations(db);
  const clock = fixedClock(opts.now ?? "2026-09-21T10:00:00Z");
  const env: Env = {
    DB: db,
    ENVIRONMENT: "test",
    ADAPTERS: "standin",
    AUTH_PROVIDER: "standin",
    PARENTS: JSON.stringify([{ email: "parent-a@example.test", owner: "Dan" }, { email: "parent-b@example.test", owner: "Partner" }]),
    SENDER_ALLOWLIST: "school@example.test",
    AUTOMATION_TOKEN: TEST_AUTOMATION_TOKEN,
    OFFICE_HOURS: "08:30-17:30",
    ...opts.env,
  };
  const featureMap = opts.features ?? registered;
  const fromRegistry: Partial<Standins> = {};
  for (const f of Object.values(featureMap)) Object.assign(fromRegistry, f.standins);
  // A new test app is a new world: calendar and outbox stand-ins are fresh per app, never the registry's shared objects
  // (the fake delivery run fills them). Auth stays registry-provided so the feature and the tests share one object.
  const { calendar: _c, outbox: _o, ...shared } = fromRegistry;
  const standins: Standins = { auth: { signedInAs: null }, calendar: { events: [] }, outbox: { sent: [] }, ...shared, ...opts.standins };
  const app = createApp({ env, db, clock, features: featureMap, log: { info() {}, error() {} } });
  const request = (path: string, init?: RequestInit) => app.request(path, init, env);
  return { app, request, db, clock, env, standins };
}
