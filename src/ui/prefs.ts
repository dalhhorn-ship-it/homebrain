// UI preferences kept on the device (HC-32): only choices such as the Taken view, never family data (PRD Q7, criterion 52).
export const TASKS_VIEW_KEY = "hb.tasksView";
export const CAL_MODE_KEY = "hb.calMode";

export function readPref(key: string): string | null {
  try { return typeof localStorage === "undefined" ? null : localStorage.getItem(key); } catch { return null; }
}
export function writePref(key: string, value: string): void {
  try { if (typeof localStorage !== "undefined") localStorage.setItem(key, value); } catch { /* private mode: the choice just does not stick */ }
}
