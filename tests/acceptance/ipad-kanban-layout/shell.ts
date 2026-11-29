// Mount the signed-in shell (public entry point src/ui/App.tsx `Shell`) with the stateful test renderer.
import { h } from "preact";
import { Mount } from "./harness";

export async function mountShell(layout: "phone" | "tablet" | "laptop" = "laptop") {
  const { Shell } = await import("../../../src/ui/App");
  const { buildRegistry } = await import("../../../src/ui/registry");
  const m = new Mount(h(Shell as any, { me: "Dan", registry: buildRegistry({}), layout, onUnauthorized: () => undefined, onLogout: () => undefined }));
  return m;
}
export const hoofdmenu = (m: Mount) => m.all((n) => n.tag === "nav" && n.props["aria-label"] === "Hoofdmenu")[0];
export const tab = (m: Mount, name: string) => m.buttons(hoofdmenu(m)?.kids).find((b) => b.kids.length && m.text([b]) === name);
export async function goto(m: Mount, name: string) {
  const t = tab(m, name);
  if (!t) throw new Error(`tab ${name} missing`);
  await m.click(t);
}
