// Dutch display helpers for civil dates (YYYY-MM-DD). Noon UTC keeps the civil day stable in any timezone.
const at = (day: string) => new Date(`${day}T12:00:00Z`);
const short = new Intl.DateTimeFormat("nl-NL", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const month = new Intl.DateTimeFormat("nl-NL", { month: "long", year: "numeric", timeZone: "UTC" });
const long = new Intl.DateTimeFormat("nl-NL", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

/** "do 24 sep" */
export const formatDay = (day: string): string => short.format(at(day)).replace(/\./g, "");
export const formatLongDay = (day: string): string => long.format(at(day));
export const formatMonth = (year: number, m: number): string => month.format(at(`${year}-${String(m).padStart(2, "0")}-01`));
export const dayNumber = (day: string): number => Number(day.slice(8, 10));
export const WEEKDAY_HEADS = ["ma", "di", "wo", "do", "vr", "za", "zo"] as const;

export const KIND_LABELS: Record<string, string> = {
  study_day: "Studiedag", holiday: "Vakantie", birthday: "Verjaardag", event: "Activiteit", deadline: "Deadline", test: "Toets", other: "Overig", dws: "DWS",
};
export const LAYER_LABELS: Record<string, string> = { cockpit: "Alleen in de app", family: "Gezinskalender", work: "Werkkalender" };
export const OWNER_LABELS: Record<string, string> = { Dan: "Dan", Partner: "Partner", Unassigned: "Niemand" };

/** Time range label: "18:30" or "hele dag". */
export const whenLabel = (time: string | null): string => time ?? "hele dag";
