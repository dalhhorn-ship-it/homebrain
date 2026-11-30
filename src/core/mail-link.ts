// "Open mail" link (HC-28). Pure; the app builds the URL, never the mail text. The RFC Message-ID is validated again here so a bad stored
// value can never reach an href. Fallback for old items: Gmail message id in the assistant account (label says so).
export interface MailLink { href: string; label: string; rfcId: string | null }
export const RFC_ID = /^[\x21-\x7e]{1,300}$/;
const GMAIL_ID = /^[A-Za-z0-9]{6,64}$/;

export function mailLinkOf(src: { ref: string; rfcId?: string | null } | null | undefined): MailLink | null {
  if (!src) return null;
  if (src.rfcId && RFC_ID.test(src.rfcId)) {
    return { href: `https://mail.google.com/mail/u/0/#search/rfc822msgid%3A${encodeURIComponent(src.rfcId)}`, label: "Open mail", rfcId: src.rfcId };
  }
  if (GMAIL_ID.test(src.ref)) return { href: `https://mail.google.com/mail/u/0/#all/${encodeURIComponent(src.ref)}`, label: "Open mail (assistentaccount)", rfcId: null };
  return null;
}
export type MailSources = Map<string, { ref: string; rfcId: string | null }>;
