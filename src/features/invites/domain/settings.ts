// HC-23 -> HC-38: the former fixed list of calendar-level date kinds, now the Agenda defaults (src/core/channels.ts holds the settings; Instellingen edits them).
import type { DateKind } from "../../../core/model";

export const DEFAULT_ENABLED: readonly DateKind[] = ["study_day", "holiday", "birthday", "event"];
