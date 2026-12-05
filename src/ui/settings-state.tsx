// HC-62: loading and load-error states shared by the Instellingen sections: two skeleton rows, or "<naam> laden lukte niet." with a retry.
export function SectionState({ name, error, onRetry }: { name: string; error: boolean; onRetry: () => void | Promise<void> }) {
  if (error) {
    return (
      <div class="section-error">
        <p>{name} laden lukte niet.</p>
        <button type="button" class="btn" onClick={() => void onRetry()}>Opnieuw proberen</button>
      </div>
    );
  }
  return <div class="skeleton" aria-hidden="true"><span class="skeleton-row" /><span class="skeleton-row" /></div>;
}

export const OFFLINE_NOTE = "Geen verbinding. Wijzigen kan straks weer.";
