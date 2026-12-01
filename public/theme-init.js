// Runs before the first stylesheet (classic script, no defer): sets data-theme from localStorage["theme"] (system|light|dark; absent = system) so there is no flash (HC-50). Keep in step with src/ui/theme.ts.
(function () {
  var c = null;
  try { c = localStorage.getItem("theme"); } catch (e) {}
  var dark = c === "dark" || (c !== "light" && !!window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.setAttribute("data-theme", dark ? "night" : "day");
  var m = document.querySelector('meta[name="theme-color"]');
  if (m) m.setAttribute("content", dark ? "#0b0c0e" : "#f5f6f8");
})();
