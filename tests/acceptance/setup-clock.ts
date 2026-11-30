// Restore real timers after every acceptance test (harness stubFetch freezes Date; TD-038).
import { afterEach, vi } from "vitest";
afterEach(() => { vi.useRealTimers(); });
