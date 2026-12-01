// HC-33 review: the start-screen retry backs off, waits while the tab is hidden, never overlaps, and resets on online / manual retry.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRetry } from "./retry";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("createRetry", () => {
  it("backs off 5, 10, 30, 60, 60 s", async () => {
    const run = vi.fn(async () => undefined);
    const r = createRetry(run, () => false);
    for (const [wait, calls] of [[5000, 1], [10000, 2], [30000, 3], [60000, 4], [60000, 5]] as const) {
      await vi.advanceTimersByTimeAsync(wait - 1); expect(run).toHaveBeenCalledTimes(calls - 1);
      await vi.advanceTimersByTimeAsync(1); expect(run).toHaveBeenCalledTimes(calls);
    }
    r.stop();
  });

  it("does not check while the document is hidden, and does when it is visible again", async () => {
    let hidden = true; const run = vi.fn(async () => undefined);
    const r = createRetry(run, () => hidden);
    await vi.advanceTimersByTimeAsync(20000); expect(run).not.toHaveBeenCalled();
    hidden = false; await vi.advanceTimersByTimeAsync(5000); expect(run).toHaveBeenCalledTimes(1);
    r.stop();
  });

  it("never starts a second check while one is still running", async () => {
    let done!: () => void; const run = vi.fn(() => new Promise<void>((res) => { done = res; }));
    const r = createRetry(run, () => false);
    await vi.advanceTimersByTimeAsync(5000); expect(run).toHaveBeenCalledTimes(1);
    r.reset(); r.reset(); await vi.advanceTimersByTimeAsync(120000);
    expect(run).toHaveBeenCalledTimes(1);
    done(); await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(5000); expect(run).toHaveBeenCalledTimes(2);
    r.stop();
  });

  it("reset (online, or the manual button) checks at once and starts the back-off over", async () => {
    const run = vi.fn(async () => undefined);
    const r = createRetry(run, () => false);
    await vi.advanceTimersByTimeAsync(5000 + 10000 + 30000); expect(run).toHaveBeenCalledTimes(3);
    r.reset(); await vi.advanceTimersByTimeAsync(0); expect(run).toHaveBeenCalledTimes(4);
    await vi.advanceTimersByTimeAsync(5000); expect(run).toHaveBeenCalledTimes(5);
    r.stop();
  });

  it("a reset during a running check makes a new check right after it ends (not after the back-off)", async () => {
    let done!: () => void; const run = vi.fn(() => new Promise<void>((res) => { done = res; }));
    const r = createRetry(run, () => false);
    await vi.advanceTimersByTimeAsync(5000); expect(run).toHaveBeenCalledTimes(1);
    r.reset(); await vi.advanceTimersByTimeAsync(0); expect(run).toHaveBeenCalledTimes(1);
    done(); await vi.advanceTimersByTimeAsync(0); expect(run).toHaveBeenCalledTimes(2);
    r.stop();
  });

  it("stop ends all checks", async () => {
    const run = vi.fn(async () => undefined);
    createRetry(run, () => false).stop();
    await vi.advanceTimersByTimeAsync(200000); expect(run).not.toHaveBeenCalled();
  });
});
