// Mail sender port (HC-13). The stand-in records to the shared outbox; delivery goes through the outbox (ADR 0007).

export interface OutMail { to: string; subject: string; text: string; html: string }
export interface MailSender { send(mail: OutMail): Promise<void> }
export type Outbox = { sent: { to: string; subject: string }[] };

export const standinOutbox: Outbox = { sent: [] };
