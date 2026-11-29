import { createStore } from "../../core/store";
import type { Feature } from "../../platform/feature";
import { runRollover } from "./domain/rollover";

export const feature: Feature = {
  jobs: [{
    name: "rollover",
    async run({ db, clock }) { await runRollover(createStore(db, clock), clock); },
  }],
};
