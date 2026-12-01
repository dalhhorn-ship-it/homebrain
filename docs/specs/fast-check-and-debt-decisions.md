# PRD: Faster local check and tech-debt decisions

> Status: approved · 2026-11-30 · by user in chat ("A en b ok": Part A and all recommended answers in Part B) · Owner: product-manager · Backlog: HC-41, HC-42, HC-43

## Problem
Every local `bash scripts/check.sh` takes about 228 s (measured 2026-11-30). Unit tests plus coverage take 20 s and the acceptance suite (621 tests) takes 12 s. The rest is 645 danfactory template self-tests (`.factory/tests`, run by `scripts/run_tests.py` on 4 CPUs). App changes almost never touch template files, so most of that time re-proves nothing (TD-019). Separately, several TECH-DEBT items sit open because they need a decision from Dan, not code.

## Goal and success measure
Keep the "land every slice green" loop cheap without lowering the bar. Success: a repeat local check with no template change finishes in under 20 s, and the open decision items are each answered or closed.

## Users and user stories
- As Dan (or the agent building for him), I want a repeat local check to be fast so that each slice lands sooner.
- As Dan, I want one clear question per debt item so that I can decide in one pass.

## Scope
**Part A. Reuse the self-test result locally.**
- After a green self-test run, check.sh stores a hash of the template files (list in `.factory/template-files.txt`) plus the self-test files, the Python version and the check version. The store is git-ignored (e.g. `.factory/cache`).
- On the next local run, if the hash is identical, the self-tests are skipped and the output says the result was reused.
- `--full` and CI (env `CI` set) always run everything. Any change to a template file, a self-test, the Python version, or a red run invalidates the stored result.
- Update the "Nothing is skipped locally or in CI" wording in `scripts/check.sh` (line 24) and `docs/policies/testing-and-metrics.md` (line 28) to "reused locally when inputs are identical; CI always runs in full".

**Part B. Decisions** (see Open questions). Output is a decision per item; code follows only for the chosen "build" answers, as separate slices.

## Non-goals
- Changing what the self-tests check.
- Skipping anything in CI.
- Speeding up the self-tests themselves.
- Building the debt items in this PRD; this only settles the decisions.

## Acceptance criteria
1. Given a green check and no template change, when check.sh runs again locally, then it finishes in under 20 s and prints that the self-test result was reused.
2. Given a stored result, when `scripts/gate.py` (a template file) is touched, then the self-tests run again and the store is refreshed only if green.
3. Given a stored result, when a self-test file changes or the Python version differs, then the self-tests run again.
4. Given env `CI` is set, when check.sh runs, then all self-tests run and no stored result is read.
5. Given `--full`, when check.sh runs, then all self-tests run.
6. Given a red self-test run, when check.sh runs next, then the self-tests run again (red never stored).
7. Given a missing or corrupt store file, when check.sh runs, then it runs the self-tests and exits normally.
8. Given the change, when check.sh passes, then the policy wording in both files matches the new behaviour and the store path is git-ignored.

## UX / behaviour notes
Output line example: `self-tests: reused (inputs unchanged since <time>); use --full to force`. Failure of the cache logic must fall back to running the tests, never to skipping them.

## Risks and assumptions
- Riskiest: the hash misses an input that the self-tests depend on, giving a false green locally. Mitigation: hash the full template list plus the test directory; CI is the backstop and always runs in full.
- Assumption: `.factory/template-files.txt` is complete. Test: a self-test that checks every file the self-tests import is in the list.

## Effort and sequencing
Part A: S to M, one slice, technical foundation, do first. Part B: decisions are minutes each; resulting build slices are S each.

## Open questions
One per item, recommended answer first.
1. **TD-013** Refuse AUTOMATION_TOKEN shorter than 32 chars at runtime? Risk: breaks live automation if the live token is short. Recommend: check the live token length first, then enforce.
2. **TD-039** docs/INDEX.md is at the doc token budget. Split the generated index into two files (recommended) or exclude it from the budget?
3. **TD-049** Unticking a card always returns it to "Te doen". Remember the previous column (recommended) or keep?
4. **TD-050** Colours for the new wall tags. Proposal: Verjaardag pink, Deadline red, Overig grey (final shades checked for contrast). Also: give the not-applicable cell an a11y role so a screen reader hears its state. Recommend: do both.
5. **TD-007** Keep or trim the projects/project_cards tables and routes added by HC-10? Recommend: keep if Dan uses them within Phase 1, otherwise trim.
6. **TD-010 / TD-030 / TD-012** Close as accepted risk with a revisit trigger (recommended: wall gains more surface; spam seen in the waitlist KV; user-supplied styling appears) or build now?
7. **TD-046** Remove the old loui-week print route after 4 weeks (earliest about 2026-12-28)? Needs a test-writer update of two locked suites. Recommend: yes, then.

## Decisions (Dan, 2026-11-30: "A en b ok" = the recommended answer for every question)
1. TD-013: enforce only after the live token length is checked. The agent cannot read a secret value; Dan checks it (stays open, warning `automation_token_weak` already logs).
2. TD-039: split the generated index into two files -> **HC-42**.
3. TD-049: unticking returns a card to the column it had before it was ticked -> **HC-43** (needs migration 0027; applying it live needs Dan's yes like every live schema change).
4. TD-050: wall tag colours (Verjaardag pink, Deadline red, Overig grey, WCAG AA contrast on the wall background) and the not-applicable cell gets an accessible state -> **HC-43**.
5. TD-007: keep the projects tables (no action; revisit if unused at Phase 1 end).
6. TD-010 / TD-030 / TD-012: closed as accepted risk with the revisit triggers above.
7. TD-046: remove the old print route on or after 2026-12-28 (test-writer updates the two locked suites first).

### Acceptance criteria for HC-43 (derived from decisions 3 and 4)
9. Given a card in column X (not "done") is ticked, when it is unticked, then it returns to column X (on top, ADR 0013).
10. Given a card ticked before this change (no remembered column), when it is unticked, then it goes to "todo" as before.
11. Given the wall shows items tagged Verjaardag, Deadline and Overig, then each tag has its own colour rule in public/wall.css, distinct from the default border, with text contrast of at least 4.5:1.
12. Given the settings matrix shows a not-applicable cell, then a screen reader hears it as a disabled switch in the off state (role=switch, aria-checked=false, aria-disabled=true) with the label "niet van toepassing".

### Acceptance criteria for HC-42 (decision 2)
13. Given `python3 scripts/docs_index.py`, then docs/INDEX.md stays under the doc token budget with all docs still reachable from it (a second generated file holds the specs/decisions rows and is linked from INDEX.md), and `docs_index.py --check` passes.
