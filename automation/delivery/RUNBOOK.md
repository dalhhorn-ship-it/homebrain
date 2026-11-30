# Delivery runbook

Schedule: a scheduled Claude run, separate from triage, daily at 07:15 Europe/Amsterdam (also sends the Sunday 07:00 digest and the weekmail the app queues on Saturday morning, HC-37: that one waits until Sunday 07:15 unless a Saturday ~08:30 run is added; the mail expires after 24 h in the outbox). Env: `APP_URL`, `DELIVERY_TOKEN` (secret; never printed). Instructions: `automation/delivery/PROMPT.md`. Tools: exactly `tools` in `config.json` (G2: deny every other tool by permission, and check it).

Contract (ADR 0007): `claim` -> per item do the connector call -> `ack` with an `echo` -> `finish`. Items carry a stable `idemKey`; events carry the marker `[parent-os:key=<idemKey>]` in the description. Retries are safe for events (marker lookup in a window of the event date plus or minus one day on the target calendar, then title and date, then create). Mail is at-most-once: if a run dies after sending but before the ack, the digest shows as "uncertain" in Meer, Automatisering and is not resent.

Kill switches: `PAUSED=delivery` makes `claim` return nothing (acks still work); `PAUSED=invites`, `digest` or `weekmail` hides those items (digest and weekmail mail are told apart by their target, so pausing one leaves the other flowing). A refused echo halts the outbox and raises a review item; clear it in the review queue after checking `config.json`.

Config (`config.json`, outside the secrets): the calendar ids for `family` and `work`, the two parent addresses (`recipients`), Dan's work address. They mirror the app config; a mismatch fails closed (the run refuses or the app refuses the echo). Set them as in docs/DEPLOY-CHECKLIST.md before the first run.

Go-live checks, in order: G1 Gmail really sends, G2 the scheduled task has only the listed tools, G3 the calendars exist and are shared with the assistant account. Then one `DRY-RUN`, then switch on the schedule. If G1 or G2 fails, delivery moves to ADR 0007 option 4 (Apps Script).

Run reports: `finish` writes the run report for automation `delivery` (Meer, Automatisering, one line in the Sunday digest). Counts: delivered, skipped, refused, errors.
