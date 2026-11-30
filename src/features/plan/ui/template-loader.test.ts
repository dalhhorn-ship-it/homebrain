import { describe, expect, it } from "vitest";
import { createTemplateLoader } from "./template-loader";

const deferred = <T>() => { let res!: (v: T) => void; let rej!: (e: unknown) => void; const p = new Promise<T>((a, b) => { res = a; rej = b; }); return { p, res, rej }; };
const tick = () => new Promise((r) => setTimeout(r, 0));

describe("template loader", () => {
  it("keeps the newest request when responses arrive out of order", async () => {
    const calls: { title: string; d: ReturnType<typeof deferred<string[]>> }[] = [];
    const got: string[][] = [];
    const l = createTemplateLoader((a: { title: string }) => { const d = deferred<string[]>(); calls.push({ title: a.title, d }); return d.p; }, (r) => got.push(r), () => got.push([]));
    l.load({ title: "..." });
    l.load({ title: "toets wiskunde" }); // fresh date/title after later keystrokes
    calls[1]!.d.res(["new"]);
    await tick();
    calls[0]!.d.res(["stale"]);
    await tick();
    expect(got).toEqual([["new"]]);
  });
  it("ignores a stale failure and a cancelled load", async () => {
    const ds: ReturnType<typeof deferred<string[]>>[] = [];
    const got: string[][] = [];
    const l = createTemplateLoader(() => { const d = deferred<string[]>(); ds.push(d); return d.p; }, (r) => got.push(r), () => got.push(["err"]));
    l.load(1); l.load(2);
    ds[0]!.rej(new Error("x"));
    l.cancel();
    ds[1]!.res(["late"]);
    await tick();
    expect(got).toEqual([]);
  });
});
