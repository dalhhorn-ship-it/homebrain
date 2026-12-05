import type { JSX } from "preact";
import { useState } from "preact/hooks";
import { usePoll } from "../api";
import { useBackLayer } from "../history";
import { Empty, ScreenTitle, TabFrame } from "../components";
import type { MeerSection, SectionProps } from "../registry";

/** The "Meer" tab: a list of the sections features contribute (Instellingen is its own destination since HC-62). */
export function MoreView({ phone = false, sections, onUnauthorized, initial, focusId, onNotice, onOpenSection }: { phone?: boolean; sections: MeerSection[]; onUnauthorized?: () => void; initial?: string | null; focusId?: string | null; onNotice?: SectionProps["onNotice"]; /** From the shell: a section id is a top tab or a Meer section. */ onOpenSection?: SectionProps["onOpenSection"] }) {
  const [open, setOpen] = useState<string | null>(initial ?? null);
  useBackLayer(open !== null, () => setOpen(null)); // browser Back leaves the section for the menu before the app is left
  const overview = usePoll<{ reviewCount: number }>(open ? null : "/views/overview", onUnauthorized, 30000);
  const reviewCount = overview.data?.reviewCount ?? 0;
  const all: MeerSection[] = sections;
  const current = all.find((s) => s.id === open);
  if (current) {
    const C = current.component as (p: SectionProps) => JSX.Element;
    return (
      <TabFrame sub={<button type="button" class="btn slim" onClick={() => setOpen(null)}>{"‹"} Meer</button>}>
        <ScreenTitle phone={phone} class="headline" style={{ marginBottom: "var(--space-3)" }}>{current.title}</ScreenTitle>
        <C onUnauthorized={onUnauthorized} onOpenSection={onOpenSection ?? setOpen} onNotice={onNotice} focusId={current.id === initial ? focusId : null} />
      </TabFrame>
    );
  }
  return (
    <TabFrame>
      <ScreenTitle phone={phone} class="sr">Meer</ScreenTitle>
      {sections.length === 0 ? <Empty>Review en Automatisering verschijnen hier zodra ze klaar zijn.</Empty> : null}
      <ul class="rows card" style={{ marginTop: "var(--space-3)" }}>
        {all.map((s) => <li key={s.id}><button type="button" class="btn grow" style={{ textAlign: "left" }} onClick={() => setOpen(s.id)}>{s.title}{s.id === "controleren" && reviewCount > 0 ? <> <span class="pill caution">{reviewCount}</span></> : null}</button></li>)}
      </ul>
    </TabFrame>
  );
}
