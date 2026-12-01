# Set up the daily mail run (triage), step by step

**What this does:** every morning at 06:30, Claude reads the new mail in the assistant account (dan.assistant.ai) and puts the dates, tests and tasks it finds into the app as proposals. That is the "triage run" from ADR 0007. The Worker cannot do this itself: it has no access to Google and no AI.

**Time needed:** about 15 minutes. **What you need:** the app address (the URL you open on your phone) and the `AUTOMATION_TOKEN` (the same value you set in Cloudflare with `wrangler secret put AUTOMATION_TOKEN`).

> Never paste the token into a chat. It only goes in the settings fields below.

---

## Step 1: find your token

The token is in your password manager, or wherever you saved it when you ran `wrangler secret put`. Cloudflare will not show it again.

**Lost it?** Make a new one and set it again. Run this on your Mac; it works from any folder:

```
openssl rand -base64 32
```

Copy the output. Then, from your homebrain folder:

```
cd <your homebrain folder> && npx wrangler secret put AUTOMATION_TOKEN --name homebrain
```

Paste the new value when it asks. Save it in your password manager.

## Step 2: make a cloud environment for homebrain

You keep the token off the "Default" environment, because your other projects use that one too.

1. Open **claude.ai/code**.
2. Click the environment name in the top bar (now "Default"), then **Add environment** (or "New environment").
3. **Name:** `homebrain`. **Network access:** Limited (keep "package managers" on).
4. **Network secrets** (in older apps: "API credentials"): add one.
   - **Host:** the host of your app URL only, without `https://` and without a path. Example: `homebrain.yourname.workers.dev`.
   - **Header:** `Authorization`. **Value:** `Bearer ` followed by the token (with a space after Bearer).
5. **Environment variables:** add these three lines:
   ```
   APP_URL=https://<your app host>
   AUTOMATION_TOKEN=placeholder
   NODE_USE_ENV_PROXY=1
   ```
   - `AUTOMATION_TOKEN=placeholder` is on purpose: the script refuses to start without some value. The real token is added to the request by the network secret from step 4, so it never sits in plain text.
   - `NODE_USE_ENV_PROXY=1` makes the script's web requests go through the cloud proxy, which is what adds the token.
6. Under **Repositories**, add `dalhhorn-ship-it/homebrain` if it asks.
7. Save.

## Step 3: create the scheduled task

1. In claude.ai/code, open **Scheduled** (sometimes called "Routines") and click **New**.
2. **Name:** `Parent OS triage`.
3. **Repository:** `dalhhorn-ship-it/homebrain`, branch `main`. **Environment:** `homebrain`.
4. **Schedule:** every day at **06:27**, time zone Europe/Amsterdam. (A few minutes before the half hour avoids the busy moment.)
5. **Connectors:** turn on **Gmail** and **Google Drive** only. They must be the assistant account (dan.assistant.ai). Turn everything else off.
6. **Each run:** a new session.
7. **Prompt:** paste this:
   ```
   Run the daily Parent OS triage. Follow automation/triage/RUNBOOK.md exactly,
   with automation/triage/PROMPT.md for each mail and automation/triage/config.json
   for the allowed tools. Gmail and Drive are read-only: never send, draft, label or
   delete anything. Never print the token. End with one line: mails processed,
   dates, cards, review items, errors.
   ```
8. Save.

## Step 4: test it once now

1. Open the task and click **Run now**.
2. Wait about 5 minutes.
3. In the app, open **Meer → Automatisering**. You should see a triage run from today.
4. Check **Controleren** and **Toetsen**. Klassenbrief 9 should give five new tests (Drenthe 18 jan, Engels song 6 22 jan, Engels song 7 12 feb, Overijssel 15 feb, Gelderland 15 mrt).

## If it goes wrong

| What you see | What it means | Fix |
|---|---|---|
| Run says `APP_URL and AUTOMATION_TOKEN are required` | The variables from step 2.5 are missing | Check the environment variables, then Run now again |
| `401` | The token is wrong, or the secret's host does not match | Check the host (no `https://`) and that the value starts with `Bearer ` |
| `request blocked: no rule allows host` | The proxy does not know the app host yet | Wait a minute, then run again; check the host spelling |
| `fetch failed` / timeout | Node is bypassing the proxy | Check that `NODE_USE_ENV_PROXY=1` is set |
| Nothing new in the app, but no error | No new mail since the last run | Fine. Mails already handled are skipped on purpose |

Stuck? Send Claude the last lines of the run (never the token), or say "help me with step N".

---
Later: the delivery run (calendar invites, 07:15) gets its own guide once HC-44 (delivery without work invites) is built.
