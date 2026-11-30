// Latest-wins loader for the prep-card template: a slow response for an old date/title must not overwrite a newer one.
export interface TemplateLoader<A> { load(args: A): void; cancel(): void }

export function createTemplateLoader<A, R>(fetchCards: (args: A) => Promise<R>, onCards: (r: R) => void, onError: () => void): TemplateLoader<A> {
  let seq = 0;
  return {
    load(args) {
      const mine = ++seq;
      fetchCards(args).then((r) => { if (mine === seq) onCards(r); }, () => { if (mine === seq) onError(); });
    },
    cancel() { seq++; },
  };
}
