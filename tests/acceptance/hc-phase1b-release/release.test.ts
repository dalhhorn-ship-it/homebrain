// HC-16 acceptance (PRD hc-phase1b-release), the TD-003 criteria only: c1 (fail closed) and c2 (check before static assets).
// Not locked (see manifest questions): c3 (dev server exports nothing to test), c4-c6 (docs), c7, c8 (process).
import { describe, expect, it } from "vitest";

describe("HC-16 TD-003 fail-closed stand-in guard", () => {
  it("c1: stand-in adapters are refused when ENVIRONMENT is unset, empty or unrecognised; still allowed in test/development", async () => {
    const { standinInProduction } = await import("../../../src/env");
    for (const environment of [undefined, "", "prod", "staging"]) {
      expect(standinInProduction({ ENVIRONMENT: environment, ADAPTERS: "standin" } as any), String(environment)).toBe(true);
      expect(standinInProduction({ ENVIRONMENT: environment, AUTH_PROVIDER: "standin" } as any), String(environment)).toBe(true);
    }
    expect(standinInProduction({ ENVIRONMENT: "production", ADAPTERS: "standin" } as any)).toBe(true);
    expect(standinInProduction({ ENVIRONMENT: "production", ADAPTERS: "google", AUTH_PROVIDER: "google" } as any)).toBe(false);
    for (const environment of ["test", "development"]) expect(standinInProduction({ ENVIRONMENT: environment, ADAPTERS: "standin" } as any)).toBe(false);
  });

  it("c2: in production (or unset) with a stand-in adapter a static-asset request fails before the asset is served", async () => {
    const worker: any = (await import("../../../src/worker")).default;
    let served = 0;
    const ASSETS = { fetch: async () => { served++; return new Response("asset-body", { status: 200 }); } };
    for (const environment of ["production", undefined]) {
      const env: any = { ENVIRONMENT: environment, ADAPTERS: "standin", AUTH_PROVIDER: "standin", ASSETS };
      let status = 0;
      let body = "";
      try {
        const res: Response = await worker.fetch(new Request("https://example.test/app.css"), env, { waitUntil() {}, passThroughOnException() {} });
        status = res.status;
        body = await res.text();
      } catch {
        status = 500; // a thrown refusal also counts as failing the request
      }
      expect(status, String(environment)).toBeGreaterThanOrEqual(400);
      expect(body).not.toContain("asset-body");
    }
    expect(served).toBe(0);
  });
});
