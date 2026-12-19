# Decision records

Owner decisions for BeeBas live here. Two ID series are used:

| Series | Source | Meaning |
|---|---|---|
| `D-01` … `D-14` | `BEEBAS_BLUEPRINT_V2.md` §18 (Open decisions register) | Product decisions that gate features |
| `AP-01` … `AP-28` | `BEEBAS_REMEDIATION_PLAN_V1.md` §5 (Owner approval register) | Execution approvals for remediation work items |

## Rules

- **The executor never fills in a decision.** Each file starts as `Status: OPEN — awaiting owner`. The owner records the answer (option chosen, reason, date).
- Work items that list an `AP-xx` or `D-xx` must not start until the related file shows `Status: DECIDED`.
- After a decision that changes the product, update the affected `BEEBAS_BLUEPRINT_V2.md` sections (Blueprint §23) in the same PR.
- Use `_template.md` for new records.

## Index — D-xx (product decisions, confirmed 2026-12-18)

| ID | Question | Status |
|---|---|---|
| D-01 | Is the 14-day no-card Pro trial still required? | DECIDED — 1. Keep the trial |
| D-02 | Is the Planner client limit 20 or 50? | DECIDED — 1. 20 clients |
| D-03 | Should users be allowed to edit existing debts after Pro cancellation? | DECIDED — 2. Block edit, allow view/delete/export |
| D-04 | Should ads appear inside authenticated Free dashboard? | DECIDED — 2. Keep ads in Free dashboard (placement conditions, no ad near debt forms/payoff results) |
| D-05 | Does a payment entry automatically change the current debt balance, or is balance updated separately? | DECIDED — 2. Ledger model (payments drive balance) |
| D-06 | Which Malaysian debt calculation methods will be accurately supported at launch? | DECIDED — 1. Generic approximation only (no AKPK/Islamic methods at launch) |
| D-07 | What is the exact rule when the user's monthly budget is below total minimum payments? | DECIDED — 2. (b) Scale proportionally + BUDGET_BELOW_MINIMUMS warning |
| D-08 | Is Couple Mode part of the current paid product or a later phase? | DECIDED — 1. Current paid feature |
| D-09 | Is Lifetime RM80 / first 100 customers still an active offer? | DECIDED — 3. Enforce cap; hide lifetime pricing if sold out |
| D-10 | Which Pro features are actually implemented and remain in the paid plan? | DECIDED — 1. Confirm list; remove unimplemented from marketing |
| D-11 | Is Planner in the current product or only a planned module? | DECIDED — 1. Planner is a paid feature |
| D-12 | Which export formats are implemented and supported? | DECIDED — 2. Add XLSX or server PDF (separate feature ticket) |
| D-13 | Is the public calculator available without registration? | DECIDED — 1. Keep limited single-debt widget |
| D-14 | What exact sharing permissions are required in Couple Mode? | DECIDED — 1. All-or-nothing (all debts visible) with explicit consent screen |

## Index — AP-xx (execution approvals, confirmed 2026-12-18)

| ID | Question | Status | Blocks |
|---|---|---|---|
| AP-01 | Migration 20260815 applied to prod? Commit as 3 separate commits | DECIDED — confirmed | R-02 |
| AP-02 | CI + branch protection on main | DECIDED — confirmed | R-03 |
| AP-03 | Read-only prod DB/Stripe for R-05 damage assessment | DECIDED — confirmed | R-05 |
| AP-04 | Success page: read-only (A) vs upgrade-only reconciliation (B) | DECIDED — A (read-only) | R-07 |
| AP-05 | Delete /api/stripe/sync (after caller check) | DECIDED — confirmed | R-08 |
| AP-06 | Debt-limit allow-list; keep past_due behaviour | DECIDED — confirmed | R-09 |
| AP-07 | Couple interim: never overwrite paid on link; paid purchase clears grant flag; kill-switch env flag | DECIDED — confirmed | R-10 |
| AP-08 | billing_events 90-day retention; webhook-only email | DECIDED — confirmed | R-11 |
| AP-09 | Refund/chargeback/failure: log + admin alert only; no auto entitlement change | DECIDED — confirmed | R-12 |
| AP-10 | Planner RLS: tighten (not disable) | DECIDED — confirmed | R-13 |
| AP-11 | Partner reads display name + email only | DECIDED — confirmed | R-14 |
| AP-12 | Invite token: 7 days / 128-bit / one-active / invalidate old codes | DECIDED — confirmed | R-15 |
| AP-13 | Rate-limit: DB-backed (no new vendor) | DECIDED — confirmed | R-15, R-17, R-25, R-26 |
| AP-14 | Adopt zod for input validation | DECIDED — confirmed | R-18 |
| AP-15 | Tie-break rule; all 4 reference examples approved as regression fixtures | DECIDED — confirmed (option A) | R-20 |
| AP-16 | Integer sen + BigInt; half-up rounding | DECIDED — confirmed | R-22 |
| AP-17 | R-23 payment order + D-07(b) scale+warn | DECIDED — confirmed | R-23 |
| AP-18 | Agent drafts English copy; owner edits | DECIDED — confirmed (option A) | R-24 |
| AP-19 | Password policy matches signup rule | DECIDED — confirmed | R-25 |
| AP-20 | Full-export: all authenticated users, own data only | DECIDED — confirmed | R-26 |
| AP-21 | Deletion: documented support process (B) now; legal review post-launch | DECIDED — confirmed (option B) | R-27 |
| AP-22 | Digest: switch default to opt-in; existing users re-opt-in; widen to all paid statuses; 16:00 MYT | DECIDED — confirmed (option A) | R-30 |
| AP-23 | Remove "Malaysia's #1" and "200+ users" until substantiated | DECIDED — confirmed | R-32 |
| AP-24 | Adopt Sentry with scrubbing | DECIDED — confirmed | R-35 |
| AP-25 | Supabase Free tier; no PITR; defer restore drill; document limitation | DECIDED — confirmed (option C) | R-36 |
| AP-26 | Entitlement architecture design record only (ADR-entitlements.md) | DECIDED — confirmed | R-34 |
| AP-27 | D-05 ledger + archive (soft-delete) instead of destructive delete | DECIDED — confirmed | R-28 |
| AP-28 | Global: migrations tested locally/staging; prod only after explicit owner approval | DECIDED — standing rule | All migrations |
| AP-29 | Adopt next-intl for BM/EN UI localisation (R-42): en default + ms, as-needed URLs, UI only, phased; blog prose/emails out of scope | DECIDED — confirmed (Option 1, 2026-12-19) | R-42 |

**Note:** D-07 was recorded in earlier sessions as option (a); the owner's 2026-12-18 confirmation overrides to option (b) "scale proportionally + warn". AP-17 is aligned with D-07(b).

AP-xx files are created when the remediation plan reaches the item that needs them (or now, if the owner prefers to batch decisions — see `_template.md`).