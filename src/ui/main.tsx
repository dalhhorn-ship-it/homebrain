// Browser entry: mounts the app and registers the minimal service worker.
import { render } from "preact";
import { featureUis } from "../generated/features.ui";
import { App, buildRegistry } from "./App";

render(<App registry={buildRegistry(featureUis)} />, document.getElementById("app")!);

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => { void navigator.serviceWorker.register("/sw.js").catch(() => undefined); });
}
