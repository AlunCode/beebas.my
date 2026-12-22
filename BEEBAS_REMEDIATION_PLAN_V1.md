# BeeBas — Remediation Plan V1

**Document status:** Draft for owner review
**Date:** 2026-12-02
**Derived from:** `GAP_REPORT_V2.md` (audit @ `main` = `431f212` + uncommitted tree)
**Governed by:** `BEEBAS_BLUEPRINT_V2.md` (product specification — **not modified by this plan**)
**Audience:** AI coding agent (executor) and the owner (approver)

---

## 0. Purpose and boundaries

`BEEBAS_BLUEPRINT_V2.md` says **what BeeBas should be**. `GAP_REPORT_V2.md` says **where the code differs**. This document says **what to change, in what order, how to prove it, and what needs the owner's sign-off**.

**In scope:** every finding in the gap report (H1–H12 and all non-`Implemented` rows in §1.1–§1.11 and §3), converted into executable work items.

**Out of scope (explicitly):**

- Rewriting BeeBas or reorganising the repository (Blueprint §1.3 rule 4, §12.3).
- Building new product features. Planner, i18n/BM UI, public-calculator expansion, new emails and similar items appear only as **parked** items (Phase 6) with the decision that unblocks them.
- Resolving any `OPEN_DECISION`. This plan lists the options and what each option changes in code. **The owner decides** (Blueprint §1.1, §18).

**Relationship to the Blueprint:** when an approved decision changes the product, update the Blueprint (§23) and add a record under `docs/decisions/` (created by R-01). This plan is the execution layer; it never overrides the Blueprint.

---

## 1. How the executor must work

### 1.1 Execution protocol (applies to every work item)

1. **One work item = one branch = one PR.** Do not bundle items. Do not start an item whose `Depends on` items are not merged.
2. **Read first:** Blueprint section(s) cited by the item, the item itself, and every file listed in it.
3. **Verify before editing.** Any path/column/enum marked `[V]` is *inferred from the gap report, not confirmed*. Confirm with `grep`/`view`/`\d table` before touching it. If reality differs from this plan, **stop and report** instead of improvising (Blueprint §1.1).
4. **Tests first** for behaviour changes: write the failing test, then the fix.
5. **Run the standard checks** (after R-03 exists): `npx tsc --noEmit`, `npm run lint`, `npx vitest run`, `npm run build`, plus `supabase test db` for DB items (after R-04).
6. **Migrations:** append-only, new dated file, never edit an applied migration (Blueprint §10.2). Test on a local/staging Supabase first. **Never apply to production** — the owner applies after approval (AP-28).
7. **Never** change production data, billing behaviour, auth, RLS, or financial calculations without the tests and migration plan in the item (Blueprint §1.3 rule 5).
8. **Keep scope tight.** If you notice an unrelated issue, add it to the PR description under "Observed, not fixed".
9. **PR report template:**
   - Work item ID and approvals referenced (with approval date/decision)
   - Files changed / migrations added
   - Tests added (names) and results
   - Before/after behaviour (mandatory for R-22, R-23)
   - Rollback instructions (mandatory for migrations)
   - Observed, not fixed

### 1.2 Stop conditions

Stop and ask the owner if: an item requires an unapproved `AP-xx` / `D-xx`; a migration would drop/alter existing data; a test cannot be written for the required behaviour; or the repo contradicts this plan in a way that changes the fix.

### 1.3 Path legend

| Mark | Meaning |
|---|---|
| (plain path) | Named in the gap report — confirmed to exist at audit time |
| `[V]` | Inferred/likely; **verify by search before editing** |
| `[NEW]` | File/migration to be created by this plan |

Proposed migration filenames use the repo's `YYYYMMDD_name.sql` convention in `supabase/migrations/` `[V]`. Dates are placeholders: rename at creation so that **lexical order matches dependency order** and sorts after the latest applied migration (`20260815_block_invite_to_linked.sql` or later).

---

## 2. Severity and priority definitions

**Severity** (impact if left unfixed)

| Level | Meaning |
|---|---|
| Critical | Active, user-triggerable corruption of entitlements/data, or cross-user exposure, exploitable now |
| High | Wrong money/entitlement/access outcome under realistic conditions, or a direct Blueprint violation with user harm |
| Medium | Weakened control, missing safeguard, or core-journey/ops gap without immediate corruption |
| Low | Hygiene, documentation, or consistency |

Severity for H1–H12 is taken from the gap report. For all other items it is **assessed in this plan** and can be challenged.

**Priority** (when)

| Level | Meaning |
|---|---|
| P0 | Do first. Blocks any further feature work or release |
| P1 | Required before the controlled launch (Blueprint §20 / Stage 3) |
| P2 | Required to complete Stage 2; schedule after P1 |
| P3 | Parked / conditional on an owner decision or later stage |

**Size:** S (≤ ½ day), M (1–2 days), L (3+ days) — rough guide for sequencing only.

---

## 3. Work-item index (progress tracker)

Status column: `☐ not started` · `◐ in progress` · `☑ merged` · `⏸ blocked (approval)`.

### Phase 0 — Foundation and safety net

| ID | Work item | Source | Sev | Pri | Size | Approvals / decisions | Status |
|---|---|---|---|---|---|---|---|
| R-01 | Agent rules + decision-record scaffold | Gap §1.1 (AGENTS.md missing), §4.6 | Low | P0 | S | — | ☑ |
| R-02 | Commit and verify uncommitted working-tree changes | Gap header, §1.2, §1.3, §1.7 | Medium | P0 | S | AP-01 | ☑ |
| R-03 | Baseline CI gate | H12, §1.11 | Medium | P0 | S | AP-02 | ◐ |
| R-04 | Database/RLS test harness | §1.3 (cross-user tests missing) | High | P0 | M | — | ☑ |
| R-05 | Read-only damage assessment (H1/H2/H3/H4 blast radius) | H1–H4 | High | P0 | S | AP-03 | ◐ |

### Phase 1 — Billing and entitlement containment

| ID | Work item | Source | Sev | Pri | Size | Approvals / decisions | Status |
|---|---|---|---|---|---|---|---|
| R-06 | Shared billing-status mapping module | H1, H2, §1.4 (lifetime `pro` vs `pro_lifetime`) | High | P0 | S | — | ☑ |
| R-07 | Checkout success page: never write `free`, verify ownership | **H1** | **Critical** | P0 | M | AP-04 | ☑ |
| R-08 | `/api/stripe/sync`: remove or fix | **H2** | High | P0 | S | AP-05 | ☑ |
| R-09 | Debt-limit trigger must cover `cancelled` | **H4** | High | P0 | M | AP-06, D-03 | ☑ |
| R-10 | Couple Mode must not overwrite paid entitlement (interim fix) | **H3** | High | P0 | M | AP-07, D-08 | ☑ |
| R-11 | Webhook idempotency, event log, single email sender | **H10**, duplicate-email row | Medium | P1 | M | AP-08 | ☑ |
| R-12 | Webhook lifecycle events (refund, dispute, payment failed, trial ending) | H10, §1.4 | Medium | P1 | M | AP-09, D-01 | ☑ |

### Phase 2 — Data isolation and application security

| ID | Work item | Source | Sev | Pri | Size | Approvals / decisions | Status |
|---|---|---|---|---|---|---|---|
| R-13 | Planner / `client_id` RLS: add `WITH CHECK`, close injection | **H7** | High | P1 | M | AP-10, D-11 | ☑ |
| R-14 | Narrow partner access to `users` row | §1.3 (partner read exposure) | Medium | P1 | S | AP-11 | ☑ |
| R-15 | Couple invite token redesign (hash, expiry, single-use) | **H8** | Medium | P1 | L | AP-12, AP-13 | ☑ |
| R-16 | Sharing audit trail + sharing-scope decision | **H9** | Medium | P1 | M | D-14, D-08 | ☑ |
| R-17 | Rate limiting (auth, invites, contact, export, checkout) | H8, §1.2, §1.9 | Medium | P1 | M | AP-13 | ☑ |
| R-18 | Server-side input validation for debt actions | §1.1 (validation library missing) | Medium | P1 | M | AP-14 | ☑ |
| R-19 | RLS coverage completion (full cross-user matrix) | §1.3, Blueprint §11.2 | High | P1 | M | — | ☑ |

### Phase 3 — Calculation trust (Blueprint Stage 1)

| ID | Work item | Source | Sev | Pri | Size | Approvals / decisions | Status |
|---|---|---|---|---|---|---|---|
| R-20 | Characterisation (golden) tests + §6.7 scenarios + reference examples | §1.5 test coverage | High | P1 | M | AP-15 | ☑ |
| R-21 | Result schema (cap flag, version, warnings) + input validation | §1.5 | Medium | P1 | M | — | ☑ |
| R-22 | Decimal-safe money in engine | **H6** | High | P1 | M | AP-16 | ☑ |
| R-23 | Excess-fund rollover + budget-below-minimums rule | **H5**, D-07 | High | P1 | M | AP-17, D-07 | ☑ |
| R-24 | Assumptions panel, estimate labels, "why this debt" | §1.5, §1.6 | Medium | P1 | M | AP-18, D-06 | ☑ |

### Phase 4 — Core journey completion (Blueprint Stage 2)

| ID | Work item | Source | Sev | Pri | Size | Approvals / decisions | Status |
|---|---|---|---|---|---|---|---|
| R-25 | Password reset flow | **H11** | Medium | P1 | M | AP-19 | ☑ |
| R-26 | Full account data export | §1.6 | Medium | P1 | M | AP-20 | ☑ |
| R-27 | Account deletion process + privacy-policy alignment | §1.6 (contradictory) | Medium | P1 | M | AP-21 | ☑ |
| R-28 | Payment/balance semantics; stop destructive `markDebtPaid` | §1.6, D-05 | Medium | P2 | M–L | AP-27, D-05 | ☑ |
| R-29 | "Data last updated" indicator | §1.6 progress dashboard | Low | P2 | S | — | ☑ |
| R-30 | Monthly digest corrections | §1.4, §1.9 | Medium | P1 | M | AP-22 | ☑ |
| R-31 | Milestone streak values: decide, don't mislead | §1.4 | Low | P3 | S | D-15 | ☑ |
| R-32 | Unverified market claims | §1.10 | Medium | P1 | S | AP-23 | ☑ |
| R-33 | Ads placement (D-04) | §1.10 | Low | P2 | S | D-04 | ☑ |
| R-34 | Entitlement architecture — design record only | §1.3, Blueprint §7.4 | Medium | P2 | M | AP-26 | ☑ |

### Phase 5 — Operations

| ID | Work item | Source | Sev | Pri | Size | Approvals / decisions | Status |
|---|---|---|---|---|---|---|---|
| R-35 | Error monitoring (Sentry or equivalent) | H12, §1.11 | Medium | P2 | M | AP-24 | ☑ |
| R-36 | Backup / restore runbook and restore drill | §1.11 | Medium | P1 | M | AP-25 | ☑ |
| R-37 | Release checklist, env separation, secret-leak guard, OAuth check | §1.1, §1.2, §1.11 | Low | P2 | S | — | ☑ |
| R-38 | Blog-automation: locate or mark not-implemented | §1.9 | Low | P3 | S | — | ☑ |

### Phase 6 — Parked / decision-dependent (no work until unblocked)

| ID | Work item | Source | Sev | Pri | Unblocked by |
|---|---|---|---|---|---|
| R-39 | Enforce D-03 outcome (edit-after-cancel) | §1.4, D-03 | Low | P3 | D-03 |
| R-40 | Lifetime "first 100" cap enforcement | §1.4, D-09 | Medium | P3 | D-09 |
| R-41 | Planner module (UI, pricing, consent, audit) | §1.8 | — | P3 | D-02, D-11, validation (Blueprint §9.3); R-13, R-19 |
| R-42 | BM/EN UI localisation | §1.10 | — | P3 | Separate i18n plan |
| R-43 | Public calculator scope expansion | §1.10, D-13 | — | P3 | D-13 |
| R-44 | Welcome / trial-ending emails | §1.9 | — | P3 | D-01 + owner scope |

---

## 4. Implementation order and dependencies

### 4.1 Sequence

```
PHASE 0  R-01 ─┬─ R-02 ── R-03 ── R-04 ── R-05
               │                     │
PHASE 1        │         R-06 ── R-07 ──┐
               │            ├─── R-08   │
               │            └─── R-11 ── R-12
               │         R-04 ── R-09
               │         R-04 ── R-10 (needs R-06)
               │
PHASE 2        │         R-04 ── R-13, R-14, R-15 ── R-16 ── R-19
               │         R-17 (needed by R-15, R-25, R-26)
               │         R-18
               │
PHASE 3        │         R-20 ── R-21 ── R-22 ── R-23 ── R-24
               │         (R-20 may start in parallel with Phase 1: engine is independent)
               │
PHASE 4        │         R-25, R-26, R-27, R-30, R-32 (after R-17 where noted)
               │         R-28 (needs D-05), R-29, R-33, R-34
PHASE 5        │         R-36 (start early), R-35, R-37, R-38
```

### 4.2 Strict ordering rules

1. **R-03 and R-04 before any behaviour change** — everything after depends on a test gate.
2. **R-06 before R-07, R-08, R-10, R-11** — one mapping function for all status writes.
3. **Phase 1 billing fixes (R-07, R-08, R-09, R-10) before Phase 2.** Gap report §4 step 1.
4. **R-20 before R-21/R-22/R-23** — never change formulas without a golden baseline.
5. **R-22 (decimal, behaviour-preserving) before R-23 (behaviour change)** so the diffs can be attributed.
6. **R-17 (rate-limit utility) before R-15, R-25, R-26.**
7. **R-15 uses expand → contract:** add new table/RPCs, ship app, *then* (separate approved migration) drop `users.couple_invite_code`.
8. **R-13, R-15, R-16, R-19 must be merged before Couple Mode is promoted or Planner is started.**
9. **Parallel-safe pairs:** (R-20 ‖ R-06…R-10), (R-36 ‖ anything), (R-32 ‖ anything). Do **not** parallelise two items that both add migrations touching `users` or `debts`.

### 4.3 Release gates

| Gate | Condition | Items |
|---|---|---|
| **G0 — Safety net** | CI green on `main`; `supabase test db` runs in CI or documented local command; damage report delivered | R-01…R-05 |
| **G1 — Billing contained** | No code path other than the webhook (and approved reconciliation module) writes `subscription_status`; free/cancelled limit enforced in DB; couple link/unlink cannot destroy purchased access | R-06…R-10 |
| **G2 — Isolation proven** | Cross-user + partner + planner RLS matrix green; invite tokens hashed/expiring; rate limits live | R-13…R-19 |
| **G3 — Calculation trusted** | §6.7 scenarios covered; decimal-safe; H5 rule approved and tested; assumptions visible | R-20…R-24 |
| **G4 — Controlled-launch ready** | Blueprint §20 items 1–15 each traceable to a merged item (see §9) | Phase 4 + R-35/R-36 |

---

## 5. Owner approval register

Nothing marked here may be implemented until you record a decision. Each item lists options and what each changes. "Default" is the plan's **proposal only** — the executor must not assume it is accepted until recorded in `docs/decisions/`.

| ID | Decision needed | Options (effect) | Default (proposal) | Blocks |
|---|---|---|---|---|
| AP-01 | Is migration `20260815_block_invite_to_linked.sql` already applied to production? OK to commit the working tree as separate commits (open-redirect; invite-by-email + templates; migration)? | If applied → commit file unchanged. If not → commit and apply via normal flow | Split into 3 commits | R-02 |
| AP-02 | CI scope and GitHub branch protection (require CI + review before merge to `main`) | Owner must set in GitHub settings; plan cannot do it | Require CI | R-03 |
| AP-03 | Permission to run **read-only** queries against production DB and Stripe, and who runs them; policy for any per-user correction | Owner runs / grants read-only access / provides exports | Owner runs provided scripts; corrections need per-user sign-off | R-05 |
| AP-04 | Success-page behaviour after fix | **A:** page is read-only; shows "confirming payment…" until webhook updates status. **B:** page performs a verified, upgrade-only reconciliation using the shared mapping module | **A** (matches Blueprint §7.5 most strictly) | R-07 |
| AP-05 | `/api/stripe/sync` | **Delete** the endpoint (no caller found) or **fix** (shared mapping, never downgrade lifetime/planner) | Delete, after confirming no caller incl. external/cron/docs | R-08 |
| AP-06 | Which `subscription_status` values may exceed 3 debts; treatment of `past_due`, `trialing` | Allow-list vs deny-list; grace for `past_due` | Allow-list of paid statuses; keep current `past_due` behaviour | R-09 |
| AP-07 | Couple interim rule: (1) never overwrite a paid status on link; (2) paid purchase after linking clears the couple-grant flag; (3) optional kill-switch to disable invite acceptance until R-10 ships; (4) how to treat already-affected users | See R-10 | Approve (1)(2); approve (3) as a temporary env flag | R-10 |
| AP-08 | `billing_events` retention; email sent only from webhook | Retention N days; success page never emails | 90 days; webhook-only email | R-11 |
| AP-09 | Policy on refund / chargeback / payment failure (auto-revoke vs notify-and-review) | Auto-revoke; manual review; grace period | Log + admin alert only, **no automatic entitlement change** until decided | R-12 |
| AP-10 | Planner RLS: **tighten** policies now, or **disable** planner policies until Stage 4 | Tighten (small change, keeps schema intent) vs disable (removes surface) | Tighten + add `client_id` guard on user policy | R-13 |
| AP-11 | Which partner-profile fields the partner may read (e.g. display name/email only) | Minimal field set via RPC/view | Display name + email only | R-14 |
| AP-12 | Invite token parameters: expiry, length, one-active-invite-per-user, **invalidating all existing 8-char codes** on cut-over | e.g. 7 days / 16 random bytes / yes / yes | 7 days, 128-bit token, invalidate old codes | R-15 |
| AP-13 | Rate-limit mechanism and thresholds | **DB-backed** counter (no new vendor) vs **Upstash/Vercel KV** (new vendor/cost) | DB-backed; thresholds in R-17 table | R-15, R-17, R-25, R-26 |
| AP-14 | Adopt `zod` (new dependency) and numeric bounds for debt inputs | zod vs hand-written guards; bounds | Adopt zod; bounds in R-18 | R-18 |
| AP-15 | Tie-break rule for equal balance/rate; 3+ owner-approved reference examples for regression fixtures | Rule options in R-20 | Rule in R-20; agent proposes examples, **owner approves** | R-20 |
| AP-16 | Decimal approach and rounding mode | **A:** integer sen + scaled-integer/`BigInt` rate maths (no dependency). **B:** `decimal.js` (new dependency). Rounding: half-up vs half-even | A, half-up at interest posting | R-22 |
| AP-17 | Monthly payment order + D-07 rule (see R-23) | Options in R-23 | Order in R-23; D-07 option (a) | R-23 |
| AP-18 | User-facing copy for estimate labels/assumptions (EN, with BM where Blueprint §5.4 requires) | Owner reviews text | Agent drafts; owner edits | R-24 |
| AP-19 | Password policy (min length) and recovery email template wording | Match current signup rule | Match signup | R-25 |
| AP-20 | Full-export scope and who may use it (all users vs Pro only) | Blueprint §20.12 implies all users | All authenticated users; own data only | R-26 |
| AP-21 | Deletion approach: **B** documented support process now (matches privacy policy), **A** in-app self-service later; retention of billing records; legal review | See R-27 | B now; legal review before launch | R-27 |
| AP-22 | Digest: is it truly opt-in? widen to `pro_lifetime`/planner? schedule time? | See R-30 | Verify default first; do not widen until opt-in confirmed | R-30 |
| AP-23 | Remove or substantiate "Malaysia's #1" and "200+ users" | Remove / substantiate with dated source | Remove until substantiated | R-32 |
| AP-24 | Adopt Sentry (new dependency/vendor) | Sentry vs equivalent vs defer | Sentry with scrubbing | R-35 |
| AP-25 | Confirm Supabase plan backup/PITR; budget for restore drill | — | Owner confirms plan tier | R-36 |
| AP-26 | Go-ahead for entitlement-architecture direction (design only) | See R-34 | Approve design record only | R-34 |
| AP-27 | D-05 outcome + soft-delete (archive) of paid debts | See R-28 | Decide D-05 first | R-28 |
| **AP-28** | **Global:** every migration is tested on staging/local and **applied to production only after your explicit approval** | — | Always | All migrations |

### 5.1 Blueprint decisions that gate work

| D-ID | Question | What the answer changes in this plan |
|---|---|---|
| D-01 | 14-day trial still wanted? | Nothing changes in code until decided. Affects R-12 (`trial_will_end`) and R-44 |
| D-02 | Planner limit 20 vs 50 | R-41 only |
| D-03 | Edit existing debts after cancellation? | R-09 (decides whether `UPDATE` is also restricted) and R-39 |
| D-04 | Ads in authenticated Free dashboard? | R-33 |
| D-05 | Payment entry changes balance, or manual? | R-28, R-29 (progress), R-26 (export fields) |
| D-06 | Which Malaysian methods supported at launch? | R-24 labelling only; no new formulas until researched and approved (Blueprint §6.3 item 7) |
| D-07 | Budget below total minimums | R-23 |
| D-08 | Couple Mode part of current paid product? | R-10 kill-switch use; R-15/R-16 priority |
| D-09 | Lifetime RM80 / first-100 still active? | R-40 |
| D-11 | Planner in product? (audit says: schema only) | R-13 framing; R-41 |
| D-13 | Public calculator scope | R-43 |
| D-14 | Couple sharing permissions | R-16 |

---

## 6. Facts to verify before coding (Phase 0 checklist)

These are assumptions in this plan that the gap report did not fully confirm. Record answers in the R-01 PR.

| V-ID | Verify | Command / method | Used by |
|---|---|---|---|
| V-01 | Exact `subscription_status` enum values (e.g. `free`, `pro`, `pro_lifetime`, `cancelled`, planner values?) | `types/database.ts`; `\dT+` / migration `001_*` | R-06, R-09, R-10, R-30 |
| V-02 | `users` columns: `couple_invitee`, `partner_id`, `couple_invite_code`, `stripe_customer_id`, `digest_*`, any `stripe_subscription_id` | `types/database.ts`; `\d users` | R-06, R-10, R-14 |
| V-03 | Current body of `check_debt_limit()` (what it counts, which events, `SECURITY DEFINER`?) | `pg_get_functiondef` / latest migration containing it | R-09 |
| V-04 | Current bodies of `link_couple`, `unlink_couple`, `lookup_inviter`, `couple_invite_blocked_for_email` (latest versions: `20260813`/`20260814`/`20260815`) | Migrations | R-10, R-15 |
| V-05 | All callers of `/api/stripe/sync` (code, docs, Stripe/Vercel config, cron) | `grep -rn "stripe/sync"` + Vercel/Stripe dashboards | R-08 |
| V-06 | All writers of `subscription_status` | `grep -rn "subscription_status"` | R-06, R-07 |
| V-07 | Locations of server actions `addDebt`, `updateDebt`, `deleteDebt`, `markDebtPaid`, `generateInviteCode`, `sendCoupleInvite`, `acceptInvite`, `leaveCouple` | `grep -rn "export async function"` under `app/` and `lib/` | R-10, R-15, R-18, R-28 |
| V-08 | Which migrations are applied in production vs repo | Supabase migration list | R-02, all migrations |
| V-09 | Semantics of `debts.user_id` vs `debts.client_id` for planner rows; any existing rows with `client_id IS NOT NULL` | `SELECT count(*) …` read-only | R-13 |
| V-10 | Money column types (`numeric` vs `float`/`real`) on `debts`, `payments` | `\d debts` | R-22 |
| V-11 | Existing DB `CHECK` constraints on debts (balance ≥ 0, rate bounds) | `\d debts` | R-18, R-21 |
| V-12 | FK `ON DELETE` behaviour from `auth.users` → `users` → `debts`/`payments`/`milestones` | `\d+` | R-27 |
| V-13 | Default value of `digest_enabled` (opt-in vs opt-out) and unsubscribe-token mechanism | Migration + `app/unsubscribe` | R-30 |
| V-14 | Node version / package scripts (`lint`, `test`, `build`), `engines` | `package.json` | R-03 |
| V-15 | Current `PayoffResult` shape and all consumers (dashboard, export, digest) | `grep -rn "PayoffResult\|calculateBoth"` | R-21, R-22, R-23 |

---

## 7. Work-item specifications

Each item: **Source · Severity/Priority · Depends on · Approvals**, then Files, Required changes, Test cases, Acceptance criteria. `Rollback` is given for migrations.

---

### Phase 0 — Foundation and safety net

#### R-01 — Agent rules and decision-record scaffold

**Source:** Gap §1.1 (AGENTS.md/CLAUDE.md missing), §4.6 · **Low / P0** · **Depends on:** — · **Approvals:** —

**Files:** `AGENTS.md` `[NEW]` (repo root), `docs/decisions/README.md` `[NEW]`, `docs/decisions/_template.md` `[NEW]`, `docs/decisions/D-01.md … D-14.md` `[NEW]` (each initially "Status: OPEN — awaiting owner"), `docs/remediation/verification-log.md` `[NEW]` (answers to V-01…V-15).

**Required changes**
- `AGENTS.md` (short): points to `BEEBAS_BLUEPRINT_V2.md` and this plan; copies Blueprint §1.3 working rules; lists the standard check commands; lists "never do" rules (no prod data changes, no editing applied migrations, no writing `subscription_status` outside approved modules, no float money in engine, no new dependency without approval).
- Decision template fields: decision, reason, date, owner approval, affected Blueprint sections, migration/compat impact, test impact, user-communication impact (Blueprint §23).
- Execute V-01…V-15 and record results. Do not fix anything in this item.

**Test cases:** n/a (documentation). Review: every `D-xx` in Blueprint §18 has a file.

**Acceptance criteria**
- `AGENTS.md` exists and references both documents.
- 14 decision stubs exist; none pre-filled with an answer.
- Verification log answers all V-items, or states "could not verify — needs owner/prod access".

---

#### R-02 — Commit and verify uncommitted working-tree changes

**Source:** Gap header; §1.2 (open-redirect guard "not yet committed"); §1.3 (migration hygiene); §1.7 (invite generation uncommitted) · **Medium / P0** · **Depends on:** R-01 · **Approvals:** AP-01

**Files:** `lib/auth/redirect.ts`, `lib/auth/__tests__/redirect.test.ts` `[NEW]`, `app/(auth)/login`, `app/(auth)/signup`, `generateInviteCode` / `sendCoupleInvite` (V-07), email templates `[V]`, `supabase/migrations/20260815_block_invite_to_linked.sql`.

**Required changes**
- Confirm (V-08) whether `20260815` is applied to production. **If applied, the file must be committed byte-for-byte unchanged.**
- Commit as three separate commits: (1) open-redirect guard + tests; (2) couple invite-by-email + templates; (3) migration `20260815`.
- Add unit tests for `safeRedirectPath` (it is security-relevant and untested).

**Test cases (vitest, `safeRedirectPath`)**
1. `/dashboard` → returned unchanged.
2. `/dashboard?tab=x` → unchanged.
3. `https://evil.com` → fallback.
4. `//evil.com` (protocol-relative) → fallback.
5. `/\evil.com` and `\\evil.com` → fallback.
6. `javascript:alert(1)` → fallback.
7. `%2F%2Fevil.com` (encoded) → fallback.
8. Empty / `undefined` / non-string → fallback.
9. `/` + 2000-character path → defined behaviour (fallback or accept; assert whichever is documented).

**Acceptance criteria**
- `git status` clean after the three commits; no migration file differs from what production applied.
- All redirect tests pass in CI (after R-03).
- Login and signup both route through `safeRedirectPath` (assert by grep in PR).

---

#### R-03 — Baseline CI gate

**Source:** H12; Gap §1.11 (CI, calculation tests in CI missing) · **Medium / P0** · **Depends on:** R-01 · **Approvals:** AP-02

**Files:** `.github/workflows/ci.yml` `[NEW]`, `package.json` (add missing scripts only, e.g. `typecheck`), `.github/pull_request_template.md` `[NEW]` (used again by R-37).

**Required changes**
- Workflow on `pull_request` and `push` to `main`: checkout → setup Node (version from `.nvmrc`/`engines`, V-14) → `npm ci` → `npx tsc --noEmit` → `npm run lint` → `npx vitest run` → `npm run build` (with dummy, non-secret env values; no real keys in CI).
- Do **not** remove `keepalive.yml`.
- Add `npm audit --omit=dev --audit-level=high` as **non-blocking** initially (report only).
- Fix only what is *needed* to make the gate pass; if existing lint/type errors are many, record them in the PR and propose a baseline rather than mass-editing.
- Owner action (AP-02): enable branch protection requiring this check.

**Test cases:** push a PR with a deliberately failing test → CI red; revert → green. Confirm 18 existing engine tests run.

**Acceptance criteria**
- CI runs typecheck, lint, vitest, build on every PR.
- Failing test blocks the check.
- No secrets in the workflow file.

---

#### R-04 — Database / RLS test harness

**Source:** Gap §1.3 ("Cross-user access tests — Missing"); Blueprint §11.2, §16.2 · **High / P0** · **Depends on:** R-03 · **Approvals:** — (no new runtime dependency; uses Supabase CLI + pgTAP, dev-time only)

**Files:** `supabase/tests/` `[NEW]`, `supabase/tests/00_helpers.test.sql` `[NEW]`, `supabase/tests/smoke_rls.test.sql` `[NEW]`, `docs/testing/db-tests.md` `[NEW]`, optional CI job added to `.github/workflows/ci.yml`.

**Required changes**
- Establish `supabase test db` (pgTAP) as the DB test runner against a local Supabase with all migrations applied.
- Helpers (SQL functions in the test schema or `00_helpers`): `tests.create_user(email)`, `tests.authenticate_as(uuid)`, `tests.authenticate_as_anon()`, `tests.clear_auth()` using `set local role authenticated` + `request.jwt.claims`.
- Smoke test: user A inserts a debt; user B cannot `SELECT`, `UPDATE`, `DELETE` it, even with its exact UUID; anon sees nothing.
- If CI cannot run Docker/Supabase cheaply, document the local command and add the CI job as a follow-up (do not block R-04 on it) — but Phase 1 DB items must still ship with passing pgTAP files run locally.

**Test cases:** smoke test above (6 assertions minimum).

**Acceptance criteria**
- `supabase test db` passes locally from a clean `supabase start` + migrations.
- Test helpers are reused by R-09, R-10, R-13, R-14, R-15, R-16, R-19.
- Documented in `docs/testing/db-tests.md`.

---

#### R-05 — Read-only damage assessment

**Source:** H1, H2, H3, H4 · **High / P0** · **Depends on:** R-01 · **Approvals:** AP-03

**Files:** `scripts/recon/` `[NEW]` (SQL files + one Node script using Stripe read-only API), `docs/ops/reports/2026-12-recon.md` `[NEW]` (output template; **no PII in the repo** — counts and anonymised IDs only).

**Required changes — produce a report, change no data**
1. **H1/H2 victims:** list users where DB `subscription_status` ≠ status implied by Stripe (active/trialing subscription → paid; one-time lifetime payment → `pro_lifetime`). Specifically: users with `stripe_customer_id` and `subscription_status = 'free'` who have a succeeded one-time lifetime payment or active subscription in Stripe.
2. **H3 victims:** users with `couple_invitee = true` and a non-null `stripe_customer_id` (possible overwritten purchase); users formerly linked whose status is `free` but who have a Stripe purchase.
3. **H4 exposure:** users with `subscription_status = 'cancelled'` and `count(debts) > 3`; of those, how many debts were created after cancellation (compare `debts.created_at` with the Stripe cancellation time).
4. **Duplicate emails:** not queryable; note as unmeasurable.
5. **Planner rows:** `count(*) FROM debts WHERE client_id IS NOT NULL` (feeds R-13, V-09).
6. **Unexpired invite codes:** count of non-null `couple_invite_code` (feeds R-15).

**Test cases:** run each query on a staging copy with seeded fixtures first; confirm zero writes (`BEGIN READ ONLY`).

**Acceptance criteria**
- Report lists counts per category and a proposed correction per category (not applied).
- Any correction is a separate, per-user, owner-approved action (AP-03), logged in `docs/ops/reports/`.
- Scripts contain no write statements (reviewed by grep for `UPDATE|INSERT|DELETE`).

---

### Phase 1 — Billing and entitlement containment

#### R-06 — Shared billing-status mapping module

**Source:** H1, H2; Gap §1.4 ("one-time payment writes `'pro'` while webhook writes `'pro_lifetime'` — contradictory") · **High / P0** · **Depends on:** R-03, V-01, V-06 · **Approvals:** —

**Files:** `lib/billing/entitlement-status.ts` `[NEW]`, `lib/billing/__tests__/entitlement-status.test.ts` `[NEW]`, `app/api/stripe/webhook/route.ts` (adopt), `app/checkout/success/page.tsx` (adopt via R-07), `app/api/stripe/sync/route.ts` (adopt or delete via R-08).

**Required changes**
- Pure functions (no DB, no Stripe client calls):
  - `PAID_STATUSES` — the exact set from V-01 that grant paid access.
  - `isPaidStatus(status)`.
  - `statusFromSubscription(sub)` — maps Stripe subscription status → app status. **Preserve the webhook's current behaviour** for each Stripe status (characterise first); do not change semantics here.
  - `statusFromCheckoutSession(session)` — one-time `payment` mode with `payment_status = 'paid'` → `pro_lifetime`; subscription mode → defer to subscription mapping; anything else → `null` (meaning "no change").
  - `resolveStatusChange(current, proposed)` — returns `null` (no write) when the change would downgrade `pro_lifetime` (or planner status) from a non-authoritative source; downgrade of lifetime allowed only through the explicit refund/dispute path (R-12).
- The webhook switches to these functions. No new behaviour except the lifetime-status alignment.

**Test cases (table-driven)**
1. subscription `active` → paid status; `trialing` → paid; `canceled` → `cancelled`; `past_due` → whatever the current webhook does (characterisation); `incomplete` → `null`.
2. checkout session mode `payment`, paid → `pro_lifetime`.
3. checkout session mode `payment`, `unpaid` → `null`.
4. checkout session mode `subscription` → delegates to subscription mapping.
5. `resolveStatusChange('pro_lifetime', 'free')` → `null`.
6. `resolveStatusChange('pro_lifetime', 'cancelled')` → `null`.
7. `resolveStatusChange('free', 'pro')` → `'pro'`.
8. `resolveStatusChange('pro', 'pro_lifetime')` → `'pro_lifetime'` (upgrade allowed).
9. Planner status never downgraded by a non-planner event.

**Acceptance criteria**
- Every status value written by `webhook/route.ts` goes through this module.
- Success page and sync route no longer contain their own status literals (verified by R-07/R-08).
- Tests pass; behaviour of existing webhook paths unchanged except `pro` vs `pro_lifetime` alignment (documented in PR).

---

#### R-07 — Checkout success page: never write `free`, verify session ownership (**H1, Critical**)

**Source:** H1; Gap §1.4; §1.2 (route-protection row); Blueprint §7.5, §20.9 · **Critical / P0** · **Depends on:** R-06 · **Approvals:** AP-04

**Files:** `app/checkout/success/page.tsx`, `lib/billing/checkout-success.ts` `[NEW]` (extracted, testable logic), `lib/billing/__tests__/checkout-success.test.ts` `[NEW]`, `lib/supabase/middleware.ts` (add `/checkout/success` to protected paths, or confirm per-page guard), `scripts/check-entitlement-writes.mjs` `[NEW]` + CI step.

**Required changes (Option A — recommended; B only if AP-04 says so)**
1. Remove the `newStatus = 'free'` default and **every** write to `users.subscription_status` from this page.
2. Retrieve the Checkout Session server-side and verify ownership: `session.metadata.supabase_user_id === user.id` **and** `session.customer === user.stripe_customer_id` (when the latter is set). On mismatch: no write, no email, redirect to `/dashboard` with a neutral message (do not reveal that the session exists).
3. Missing/invalid `session_id`: render a neutral "payment status" page; **no database write**.
4. Page reads current status from the DB and shows "Confirming your payment…" until the webhook has updated it (small client-side refresh/poll, bounded, with a timeout message and support link).
5. Remove payment-confirmation email sending from this page (single sender = webhook, see R-11).
6. *(If AP-04 = B)* instead of removing writes: call `resolveStatusChange` from R-06 with a session proven to belong to the user and `payment_status = 'paid'`; upgrade-only; never writes `free`.
7. Guard script: `scripts/check-entitlement-writes.mjs` fails CI if `subscription_status` is assigned in `.update(`/`.upsert(` outside an allow-list (`app/api/stripe/webhook/route.ts`, the R-06 module's callers listed explicitly, `supabase/migrations/**`).

**Test cases**
1. `pro_lifetime` user opens `/checkout/success` without `session_id` → status unchanged (still `pro_lifetime`).
2. `pro` user with `stripe_customer_id`, no `session_id` → unchanged.
3. Session whose `metadata.supabase_user_id` is another user → no DB write, no email, redirect.
4. Session whose `customer` ≠ user's `stripe_customer_id` → same as 3.
5. Valid own session, `payment_status = 'unpaid'` → no write.
6. Valid own session, paid (Option A) → no write by the page; page shows "confirming" while status is still `free`; shows success once DB status is paid.
7. Unauthenticated request → redirect to login (using `safeRedirectPath`).
8. No `sendEmail` call from the page module (assert by mock or grep).
9. Guard script: introduce a forbidden write in a scratch branch → script exits non-zero.

**Acceptance criteria**
- `grep -n "subscription_status" app/checkout/success/page.tsx` shows **no assignment/update**.
- Cases 1–9 pass.
- A lifetime customer can no longer be downgraded by visiting the success URL.
- Guard script runs in CI (R-03 workflow updated).

---

#### R-08 — `/api/stripe/sync`: remove or fix (**H2**)

**Source:** H2; Gap §1.4 · **High / P0** · **Depends on:** R-06, V-05 · **Approvals:** AP-05

**Files:** `app/api/stripe/sync/route.ts`; any caller found by V-05; `README`/`NEXT_STEPS` mentions.

**Required changes**
- **Default (delete):** prove no caller (code, docs, Stripe/Vercel/GitHub configuration), then delete the route and its references. Endpoint returns 404 afterwards.
- **Alternative (fix):** keep route; use R-06 `resolveStatusChange`; never write `free` when a lifetime/planner status exists; verify the authenticated user owns the customer; add rate limit (R-17).

**Test cases**
- *Delete:* `POST /api/stripe/sync` → 404; build passes; grep finds no references.
- *Fix:* authenticated `pro_lifetime` user POSTs → status unchanged; `pro` user with no active subscription and no lifetime evidence → behaviour per R-06; unauthenticated → 401.

**Acceptance criteria:** a lifetime purchaser cannot be downgraded via this endpoint (either it no longer exists, or the case-1 test passes).

---

#### R-09 — Debt-limit trigger must cover `cancelled` (**H4**)

**Source:** H4; Gap §1.4 (cancellation row); Blueprint §7.6, §20.8 · **High / P0** · **Depends on:** R-04, V-01, V-03 · **Approvals:** AP-06, AP-28; D-03 informs the `UPDATE` question

**Files:** `supabase/migrations/20261203_debt_limit_cover_cancelled.sql` `[NEW]`, `supabase/tests/debt_limit.test.sql` `[NEW]`, `debt-form.tsx` (no change expected; UI already blocks).

**Required changes**
- `CREATE OR REPLACE FUNCTION check_debt_limit()` (start from the **current** body, V-03; change only the predicate): block INSERT when the user's status is **not** in the approved paid allow-list and they already have ≥ 3 debts. Preserve the existing error message/code the UI may depend on.
- Add `pg_advisory_xact_lock(hashtext(NEW.user_id::text))` before counting, to remove the race where two concurrent inserts both pass at count = 2.
- Do **not** affect existing rows: trigger is INSERT-time. Cancelled users with > 3 debts keep them; `SELECT`/`DELETE` unaffected. `UPDATE` restriction only if D-03 says so (R-39).
- Confirm what is counted (own debts only; `client_id IS NULL` for individuals — V-09) and keep that scope.

**Test cases (pgTAP)**
1. `free`, 3 debts → 4th INSERT raises.
2. `cancelled`, 3 debts → 4th INSERT raises (**the fix**).
3. `cancelled`, 5 existing debts → INSERT raises; UPDATE of an existing debt succeeds (until D-03); DELETE succeeds.
4. `pro` / `pro_lifetime` / planner status (per V-01) → INSERT beyond 3 succeeds.
5. Couple invitee granted `pro` → INSERT beyond 3 succeeds (until R-34 changes the model).
6. Concurrency: two sessions insert simultaneously at count 2 → exactly one succeeds.
7. User B's debts never count toward user A's limit.
8. Service-role insert for a `free` user at limit → still raises (trigger applies regardless of RLS bypass).

**Acceptance criteria**
- Tests 1–8 pass on a clean database with all migrations.
- Direct REST/RPC insert as a cancelled user at limit is rejected.
- No existing data modified. **Rollback:** re-create the previous function body from `20260xxx` (the migration that last defined it).

---

#### R-10 — Couple Mode must not overwrite paid entitlement (interim fix) (**H3**)

**Source:** H3; Gap §1.7; Blueprint §8.2 · **High / P0** · **Depends on:** R-04, R-06, R-05 (data findings), V-02, V-04 · **Approvals:** AP-07, AP-28; D-08

**Files:** `supabase/migrations/20261204_couple_preserve_paid_entitlement.sql` `[NEW]`, `supabase/tests/couple_entitlement.test.sql` `[NEW]`, `app/api/stripe/webhook/route.ts` (clear flag on paid events), `acceptInvite`/`leaveCouple` actions (V-07; only if they set status themselves), `app/invite/[code]` (copy only if needed).

**Required changes (interim — the durable fix is R-34)**
1. **Containment first (if AP-07 approves):** env flag `COUPLE_MODE_ACCEPT_ENABLED` (default on) that makes `acceptInvite` return a friendly "temporarily unavailable" while R-10 is in review. Remove or leave on after merge per owner.
2. `link_couple()` (replace function; start from current body, V-04):
   - Grant `'pro'` + `couple_invitee = true` **only** if the invitee's current status is `free` or `cancelled`.
   - If the invitee already has `pro`, `pro_lifetime`, or a planner status: **do not touch** `subscription_status`, set `couple_invitee = false`.
   - Keep all existing guards (`20260815` block-invite-to-linked, self-link prevention, single partner).
3. `unlink_couple()`: reset a member to `free` **only if** `couple_invitee = true` for that member; otherwise leave status untouched. Always clear `couple_invitee` and `partner_id`.
4. Webhook: on any event that results in a paid status for a user (subscription active/trialing, lifetime payment), also set `couple_invitee = false` in the same update, so a later unlink cannot revoke a purchase.
5. Existing affected users: **no automatic data change.** Use the R-05 report; each correction is a manual, owner-approved action.
6. Document the **known interim limitation**: if the inviter later loses Pro, the invitee's grant behaviour is unchanged by this item (VERIFY and record; fixed by R-34).

**Test cases (pgTAP + vitest for webhook)**
1. Invitee `free` → link → `pro` + flag true → unlink → `free`, flag false.
2. Invitee `cancelled` → link → `pro` grant → unlink → `free`.
3. Invitee `pro_lifetime` → link → status still `pro_lifetime`, flag false → unlink → still `pro_lifetime`.
4. Invitee on active paid `pro` → link → unchanged; unlink → unchanged.
5. Invitee `free`, linked (grant), then webhook records a lifetime purchase → `pro_lifetime`, flag false → unlink → still `pro_lifetime`.
6. Invitee `free`, linked, then webhook records an active subscription → paid, flag false → unlink → still paid.
7. Inviter's own status is identical before link, after link, after unlink.
8. Unlink by either member produces identical results for the invitee.
9. Third user cannot call `unlink_couple` on someone else's link (existing behaviour re-asserted).
10. With `COUPLE_MODE_ACCEPT_ENABLED=false`, `acceptInvite` makes no DB change.

**Acceptance criteria**
- Tests 1–10 pass.
- A Pro/lifetime user can accept and leave Couple Mode with no change to their paid status.
- No code path other than the webhook/`link_couple`/`unlink_couple` writes the couple-grant flag.
- **Rollback:** restore previous function bodies (`20260813`/`20260814`/`20260815`) via a new forward migration; the webhook change is reverted by revert-PR.

---

#### R-11 — Webhook idempotency, event log, single email sender (**H10**)

**Source:** H10; Gap §1.4 (webhook idempotency; duplicate payment email); §1.9 · **Medium / P1** · **Depends on:** R-04, R-06, R-07 · **Approvals:** AP-08, AP-28

**Files:** `supabase/migrations/20261205_billing_events.sql` `[NEW]`, `supabase/tests/billing_events.test.sql` `[NEW]`, `app/api/stripe/webhook/route.ts`, `lib/billing/process-event.ts` `[NEW]` (extracted handler), `lib/billing/__tests__/process-event.test.ts` `[NEW]`, `lib/email.ts` (callers only).

**Required changes**
- Table `billing_events`: `stripe_event_id text PRIMARY KEY`, `type text`, `livemode boolean`, `object_id text`, `received_at timestamptz default now()`, `processed_at timestamptz`, `status text check in ('received','processed','failed','ignored')`, `error text`, `email_sent boolean default false`. **Store no card/PII/debt data** (Blueprint §11.3). RLS enabled, **no policies** (service-role only).
- Handler flow: verify signature (existing) → `INSERT … ON CONFLICT DO NOTHING`; if the row exists with `processed` → return 200 immediately; if `received`/`failed` → reprocess; on success set `processed`; on exception set `failed` and return 5xx so Stripe retries.
- **Event ordering:** for subscription events, re-fetch the subscription from Stripe and derive status from the fetched object (not from the possibly stale event payload).
- Payment-confirmation email: sent only from the webhook, only when `email_sent = false`, then flipped to true.
- Retention job: delete rows older than the AP-08 period (cron or manual note).

**Test cases**
1. Same event ID delivered twice → state change executed once; second returns 200.
2. Handler throws after DB write → row `failed`; retry succeeds; final state correct; email not sent twice.
3. Two concurrent deliveries of the same event → one processes (PK conflict).
4. `customer.subscription.updated(active)` processed after `…deleted` → final status `cancelled` (re-fetch rule).
5. Invalid signature → 400, no row written.
6. Unknown event type → 200, row `ignored`.
7. Lifetime purchase → exactly one confirmation email across 3 deliveries.
8. RLS: authenticated and anon users cannot `SELECT` from `billing_events`.

**Acceptance criteria**
- Tests 1–8 pass.
- Stripe CLI replay of the same event (`stripe events resend`) causes no duplicate side-effect.
- Only one code path sends the payment-confirmation email. **Rollback:** drop `billing_events` (new table, no dependents) and revert webhook.

---

#### R-12 — Webhook lifecycle events (refund, dispute, payment failed, trial ending)

**Source:** H10; Gap §1.4 (subscription lifecycle "Partial"); Blueprint §7.5 · **Medium / P1** · **Depends on:** R-11 · **Approvals:** AP-09; D-01 (trial)

**Files:** `lib/billing/process-event.ts`, `lib/email.ts`, admin-alert email template `[NEW]`.

**Required changes**
- Add handlers for `invoice.payment_failed`, `charge.refunded`, `charge.dispute.created`, `charge.dispute.closed`, `customer.subscription.trial_will_end`.
- **Until AP-09 is decided:** each handler only **records** the event in `billing_events` and sends an **admin alert** (no customer email, no entitlement change).
- After AP-09: implement the chosen policy through `resolveStatusChange` (lifetime refund/dispute is the only path allowed to downgrade `pro_lifetime`).
- `trial_will_end`: log only until D-01 is decided; no customer email (R-44 if wanted).
- Add a reconciliation script (manual, read-only first) comparing Stripe subscription states to DB statuses to catch portal-only changes.

**Test cases:** each event type → expected `billing_events` row + alert; no entitlement change before AP-09; duplicate delivery → one alert; refund of an unrelated charge → ignored.

**Acceptance criteria:** unhandled lifecycle events no longer silently pass; admin is alerted; no automatic entitlement change without an approved policy.

---

### Phase 2 — Data isolation and application security

#### R-13 — Planner / `client_id` RLS: add `WITH CHECK`, close injection (**H7**)

**Source:** H7; Gap §1.3, §1.8; Blueprint §9.2, §10.2, §11.2 · **High / P1** · **Depends on:** R-04, R-05 (row count), V-09 · **Approvals:** AP-10, AP-28; D-11

**Files:** `supabase/migrations/20261206_planner_rls_with_check.sql` `[NEW]`, `supabase/tests/rls_planner.test.sql` `[NEW]`; original policy lives in `20260407_planner_mode.sql` (**do not edit**).

**Required changes**
- Drop policy `debts: planner access through client` and replace with **per-command** policies (SELECT / INSERT / UPDATE / DELETE), each with explicit `USING` and, for INSERT/UPDATE, `WITH CHECK`:
  - Planner may touch a row only if `client_id` references a `clients` row whose planner is `auth.uid()` **and** `user_id = auth.uid()` (the planner is the row owner) — **confirm semantics with V-09 before writing**; if planner rows are modelled differently, stop and report.
  - A planner can **never** INSERT/UPDATE a row with `user_id` ≠ their own.
- Own-row policy for normal users: add `WITH CHECK (user_id = auth.uid() AND client_id IS NULL)` so an individual cannot attach their row to a planner's client.
- Review the same pattern on every other table with a planner policy (`payments`, `milestones`, `clients` — V-09) and apply the same fix.
- **If AP-10 = disable:** drop the planner policies entirely (Planner has no UI, D-11) and keep a documented plan to recreate them in R-41.
- If R-05 shows existing rows with `client_id IS NOT NULL`, **stop** — do not alter or remove data; report.

**Test cases (pgTAP; users: planner P1, planner P2, individual U)**
1. P1 inserts a debt with `client_id` = own client, `user_id` = P1 → OK.
2. P1 inserts with `client_id` = own client, `user_id` = U → **denied** (the H7a exploit).
3. P1 inserts with `client_id` = P2's client → denied.
4. U updates own debt setting `client_id` = P1's client → **denied** (the H7b exploit).
5. U inserts own debt with `client_id` = P1's client → denied.
6. P1 `SELECT` sees only own clients' rows; P2 sees none of P1's.
7. P1 `UPDATE` changing a row's `user_id` to U → denied.
8. Guessed UUID of a P2 debt: `SELECT`/`UPDATE`/`DELETE` by P1 and U → 0 rows / denied.
9. Anon: no access to any planner table.
10. Regression: individual user's normal CRUD on own debts still works.

**Acceptance criteria:** tests 1–10 pass; no data altered; policy list for `debts` documented in the migration header. **Rollback:** forward migration that recreates the original policy (kept in the PR description), only if the owner requests.

---

#### R-14 — Narrow partner access to the `users` row

**Source:** Gap §1.3 ("Partner read of `users` row … includes `stripe_customer_id`, `couple_invite_code`, `digest_*`") · **Medium / P1** · **Depends on:** R-04, R-10, V-02 · **Approvals:** AP-11, AP-28

**Files:** `supabase/migrations/20261207_partner_profile_minimal.sql` `[NEW]`, `supabase/tests/rls_partner_profile.test.sql` `[NEW]`; dashboard code that reads the partner row (V-07: grep for `partner_id` reads); `20260813`/`20260814` policies (**do not edit**).

**Required changes**
- Drop the partner `SELECT` policy on `users` (the one added in `20260813`, recursion-fixed in `20260814`).
- Add `SECURITY DEFINER` function `get_partner_profile()` (fixed `search_path`, returns only the AP-11 fields for the caller's **current** partner; returns nothing if unlinked). Grant `EXECUTE` to `authenticated` only.
- Update the dashboard/invite UI to use the function instead of selecting from `users`.
- Keep the debts SELECT policy for partners unchanged (R-16 decides scope).

**Test cases**
1. Linked partner calls `get_partner_profile()` → only approved fields.
2. Partner `SELECT stripe_customer_id FROM users WHERE id = partner` → 0 rows.
3. After unlink → `get_partner_profile()` returns nothing.
4. Unrelated user → nothing.
5. Anon → permission denied.
6. Regression: the infinite-recursion bug fixed in `20260814` does not return (querying `users` as a linked user terminates).

**Acceptance criteria:** partner can no longer read billing/invite/digest columns; UI still shows partner name/email; tests pass.

---

#### R-15 — Couple invite token redesign (**H8**)

**Source:** H8; Gap §1.3, §1.7; Blueprint §8.3 · **Medium / P1** · **Depends on:** R-04, R-10, R-17, V-04, V-07 · **Approvals:** AP-12, AP-13, AP-28; D-08

**Files:** `supabase/migrations/20261208_couple_invites.sql` `[NEW]` (expand), `supabase/migrations/2027xxxx_drop_legacy_invite_code.sql` `[NEW]` (contract — **separate, later, separately approved**), `supabase/tests/couple_invites.test.sql` `[NEW]`, `generateInviteCode`, `sendCoupleInvite`, `acceptInvite`, `app/invite/[code]`, `lookup_inviter` / `link_couple` RPCs, `lib/email.ts`.

**Required changes**
- New table `couple_invites`: `id uuid pk`, `inviter_id uuid fk`, `token_hash bytea unique not null`, `invitee_email_hash` (optional, only if invite-by-email needs binding — decide with owner), `created_at`, `expires_at not null`, `consumed_at`, `consumed_by`, `revoked_at`. RLS enabled; inviter can `SELECT` own rows (without `token_hash`) via a view/RPC; no direct writes.
- Token: ≥ 128 bits from a CSPRNG, generated **server-side**, URL-safe, shown/sent once; DB stores only `sha256(token)`.
- RPCs (new versions, same security posture as today): `create_couple_invite()`, `lookup_inviter(token)` (returns minimal inviter display data; identical response for invalid/expired/consumed/revoked), `link_couple(token)` (atomic: select-for-update the invite, check not expired/consumed/revoked, check neither user already linked, link, mark consumed).
- One active invite per inviter (new invite revokes the previous).
- Cut-over: ship app reading **both** paths briefly (expand), then invalidate legacy 8-char codes (AP-12), then drop `users.couple_invite_code` in the later contract migration.
- Rate-limit creation, lookup and redemption using R-17.
- Invitation emails must not leak whether an address has an account (keep `couple_invite_blocked_for_email` behaviour but rate-limited; document the residual enumeration risk).

**Test cases**
1. Token ≥ 16 random bytes; two generations never equal (statistical test on 1,000).
2. DB row never contains the plaintext token (assert `token_hash` ≠ token and no token column).
3. Redeem valid token → linked, `consumed_at` set.
4. Redeem same token again → fails (single-use) with the same generic error as invalid.
5. Expired token → generic failure.
6. Revoked token → generic failure.
7. Two users redeem concurrently → exactly one succeeds.
8. Self-redeem → fails. Already-linked inviter or invitee → fails.
9. `lookup_inviter` with random tokens: 100 attempts → rate-limited after threshold.
10. Inviter creates a second invite → first becomes unusable.
11. Unauthenticated redeem → denied.
12. Legacy code after cut-over → fails.

**Acceptance criteria:** tests 1–12 pass; no plaintext token storage; expiry enforced in the DB function, not only in the app; contract migration only after the owner confirms no remaining legacy dependency. **Rollback (expand migration):** drop `couple_invites` and restore previous RPCs from `20260808`/`20260813`/`20260815` forward-migration.

---

#### R-16 — Sharing audit trail and sharing-scope decision (**H9**)

**Source:** H9; Gap §1.7; Blueprint §8.1, §8.3 · **Medium / P1** · **Depends on:** R-10, R-15 · **Approvals:** D-14, D-08, AP-28

**Files:** `supabase/migrations/20261209_sharing_audit.sql` `[NEW]`, `supabase/tests/sharing_audit.test.sql` `[NEW]`, `app/invite/[code]` (consent copy), settings page for couple `[V]`.

**Required changes**
- Table `sharing_audit_events`: `id`, `event_type` (`invite_created`, `invite_accepted`, `invite_revoked`, `invite_expired`, `unlinked`), `actor_id`, `subject_id` nullable, `created_at`, `metadata jsonb` (**no balances, debt names or tokens**). RLS: a user may `SELECT` events where they are actor or subject; **no direct INSERT/UPDATE/DELETE** — written only inside the SECURITY DEFINER couple RPCs.
- Add "revoke pending invite" action (Blueprint §8.1 "owner can revoke").
- Consent screen on the accept page stating exactly what the partner will see (today: all debt records of the other user — D-14 current behaviour). Wording requires owner review.
- **D-14 decision recorded in `docs/decisions/`:** (a) accept all-or-nothing for launch with explicit consent copy; or (b) specify granular permissions (new design, out of this plan). Also decide whether partners should see `payments`/`milestones` (Gap §1.3) — currently they cannot.

**Test cases**
1. Create → accept → unlink produces three events with correct actors.
2. Revoke pending invite produces `invite_revoked`.
3. User X cannot read events where X is neither actor nor subject.
4. Direct `INSERT` into the table as an authenticated user → denied.
5. `metadata` never contains forbidden keys (assert on RPC-written rows).
6. Audit rows survive unlink.

**Acceptance criteria:** every invite/accept/revoke/unlink action leaves an audit row; consent text shown before data sharing; D-14 recorded.

---

#### R-17 — Rate limiting

**Source:** H8; Gap §1.2 (auth rate limiting missing), §1.9 (contact form), §1.3; Blueprint §11.3 · **Medium / P1** · **Depends on:** R-03 · **Approvals:** AP-13, AP-28 (if DB-backed table)

**Files:** `lib/security/rate-limit.ts` `[NEW]`, `lib/security/__tests__/rate-limit.test.ts` `[NEW]`; if DB-backed: `supabase/migrations/20261210_rate_limits.sql` `[NEW]`; call sites: `lib/auth/actions.ts` (login, signup, forgot-password), `app/actions/contact.ts`, invite actions, `app/api/stripe/checkout/route.ts`, export route (R-26).

**Required changes**
- One small utility `rateLimit(key, {limit, windowSec})` returning `{ok, retryAfter}`; fixed/sliding window; **fail-closed for security-sensitive keys (auth, invites) and fail-open with logging for low-risk ones (contact)** — state the choice in code comments.
- Keys use hashed IP + (where applicable) normalised email/user ID; never store raw email or IP longer than the window.
- Proposed defaults (owner may change under AP-13):

| Action | Key | Limit |
|---|---|---|
| Login | IP + email | 10 / 15 min |
| Signup | IP | 5 / hour |
| Forgot-password | IP + email | 5 / hour |
| Contact form | IP | 5 / hour |
| Create invite / send invite email | user | 10 / day |
| Lookup invite token | IP | 20 / 10 min |
| Redeem invite | user + IP | 10 / hour |
| Create checkout session | user | 20 / hour |
| Account export | user | 3 / day |

- Return generic, non-revealing errors with a `Retry-After`.

**Test cases:** under limit → ok; at limit → blocked; window expiry → allowed again; separate keys independent; concurrent calls do not exceed limit by more than one (DB-backed: atomic upsert); keys do not contain raw email (assert hashed).

**Acceptance criteria:** every listed endpoint is limited; limits configurable in one file; tests pass; behaviour under limiter failure documented.

---

#### R-18 — Server-side input validation for debt actions

**Source:** Gap §1.1 (validation library missing), §1.5 (input validation); Blueprint §11.3, §12.5 · **Medium / P1** · **Depends on:** R-03, V-07, V-11 · **Approvals:** AP-14

**Files:** `lib/validation/debt.ts` `[NEW]`, `lib/validation/__tests__/debt.test.ts` `[NEW]`, `addDebt`, `updateDebt`, `deleteDebt`, `markDebtPaid` (V-07), `package.json` (zod, if approved).

**Required changes**
- Replace raw `parseFloat(formData.get(...))` with schema parsing. Reject `NaN`, `Infinity`, negatives, non-numeric strings, over-length names/notes.
- Proposed bounds (owner may change): balance 0 – 100,000,000; minimum payment 0 – balance upper bound; annual rate 0 – 100 (%) with ≤ 2–4 dp; name 1–80 chars; category from allow-list or custom (Pro-gated, as today).
- Derive `user_id` from the session only; ignore any client-supplied owner ID (Blueprint §12.5).
- Predictable error shape: `{ ok: false, errors: { field: message } }`; messages in plain English, no stack traces.
- Money parsing at the boundary converts to the representation R-22 settles on (do not change before R-22; add a TODO).

**Test cases:** valid input passes; `"abc"`, `""`, `"-1"`, `"1e309"`, `"NaN"`, `"1,000.50"` (document accepted/rejected form); 200-char name rejected; rate `101` rejected; supplied `user_id` in FormData ignored; ID of another user's debt in `updateDebt`/`deleteDebt` → no effect (RLS) and a safe error; Free user adding 4th debt → server error even if UI bypassed (relies on R-09).

**Acceptance criteria:** no server action parses money without the schema; invalid inputs never reach the DB; tests pass.

---

#### R-19 — RLS coverage completion (full cross-user matrix)

**Source:** Gap §1.3; Blueprint §11.2, §19.2 priority 1, §20.3 · **High / P1** · **Depends on:** R-04, R-13, R-14, R-15, R-16 · **Approvals:** AP-28 (none needed if tests only)

**Files:** `supabase/tests/rls_matrix_*.test.sql` `[NEW]` (one file per table), `docs/testing/rls-matrix.md` `[NEW]`.

**Required changes:** for **every** user-data table (V-02/V-09 list: `users`, `debts`, `payments`, `milestones`, `clients`, `couple_invites`, `sharing_audit_events`, `billing_events`, `rate_limits`, plus any other found), test every command × actor.

| Actor ↓ / Command → | SELECT | INSERT | UPDATE | DELETE |
|---|---|---|---|---|
| Owner | allowed | allowed (own) | allowed (own) | allowed (own) |
| Other authenticated user (exact UUID) | 0 rows | denied | 0 rows | 0 rows |
| Linked partner | per D-14 | denied | denied | denied |
| Ex-partner (after unlink) | 0 rows | denied | denied | denied |
| Planner (non-client data) | 0 rows | denied | denied | denied |
| Anon | denied | denied | denied | denied |

**Test cases:** the matrix above for each table, plus: INSERT with someone else's `user_id`; UPDATE changing `user_id`; guessed UUID; partner access ends **immediately** after unlink (same session).

**Acceptance criteria:** matrix file exists per table and passes; CI (or documented local) runs it; a table without a matrix file fails a checklist step in the PR template (R-37).

---

### Phase 3 — Calculation trust (Blueprint Stage 1)

> **Rules for the whole phase:** (1) no formula change without a before/after table in the PR (Blueprint §1.3 rule 6, §6.7); (2) every behaviour change bumps `CALC_ENGINE_VERSION`; (3) no Malaysian product-specific formula is invented (Blueprint §6.3 item 7); (4) the engine stays pure — no DB, React, Next, Stripe imports (Blueprint §12.4).

#### R-20 — Characterisation (golden) tests, §6.7 scenarios, reference examples

**Source:** Gap §1.5 (test coverage vs §6.7); Blueprint §6.7 · **High / P1** · **Depends on:** R-03, V-15 · **Approvals:** AP-15

**Files:** `lib/calculator/__tests__/engine.test.ts` (extend), `lib/calculator/__tests__/golden.test.ts` `[NEW]`, `lib/calculator/__fixtures__/golden-current.json` `[NEW]`, `lib/calculator/__fixtures__/reference-cases.json` `[NEW]`.

**Required changes**
1. **Golden capture (before any engine change):** run the *current* engine over a fixed set of ≥ 15 input scenarios (single/multi debt, both strategies, with/without extra) and store full outputs in `golden-current.json`. This documents today's behaviour, including known-wrong behaviour (H5), labelled as such.
2. Add the §6.7 scenarios. Scenarios whose expected result depends on an undecided rule are written as `it.todo` / `describe.skip` with the decision ID in the title — they are **not** guessed.
3. **Tie-break rule (AP-15, proposal):** snowball → balance asc, then rate desc, then stable ID asc; avalanche → rate desc, then balance asc, then stable ID asc. Tests must prove order is deterministic regardless of input order.
4. Reference examples: the agent proposes 3+ hand-verifiable cases (e.g. the 0%-interest case in R-23); **owner approves** before they become regression fixtures.

**§6.7 scenario → test mapping**

| §6.7 scenario | Test assertion | Depends on |
|---|---|---|
| One debt, no extra | RM1,000, min RM100, 0% → 10 months, interest 0, total paid 1,000 | — |
| Equal balances | ordering equals tie-break rule; swapping input order gives identical output | AP-15 |
| Equal interest rates | avalanche falls back to balance asc | AP-15 |
| Snowball / avalanche ordering | already covered; keep | — |
| Extra clears a debt mid-period | leftover extra reaches next debt the same month | R-23 (`todo` until then) |
| Rollover of cleared minimum | already covered; keep | — |
| Budget below total minimums | per D-07 | R-23 (`todo`) |
| Zero interest | total interest exactly 0; no float drift | — |
| Very high rate | e.g. 1000% annual: no overflow/NaN; terminates; cap flag if applicable | R-21 |
| Zero balance | debt excluded; no divide-by-zero; empty/valid result | R-21 |
| Invalid negative balance/rate/payment | throws typed input error naming the field | R-21 |
| Rounding edge cases | see R-22 table | R-22 |
| 600-month limit | negative-amortisation input → `hitMaxMonths = true`, no payoff date | R-21 |
| Strategy comparison, identical inputs | one debt → both strategies identical; baseline identical | — |
| Regression on approved examples | fixtures from `reference-cases.json` | AP-15 |

**Acceptance criteria:** golden file committed; all §6.7 rows are either passing tests or explicit `todo` entries tagged with the blocking item; 18 existing tests still pass; CI green.

---

#### R-21 — Result schema (cap flag, version, warnings) and input validation

**Source:** Gap §1.5 (cap not flagged; no version/warnings; no validation); Blueprint §6.6 · **Medium / P1** · **Depends on:** R-20 · **Approvals:** —

**Files:** `lib/calculator/engine.ts`, `lib/calculator/types.ts` `[V]`, consumers from V-15 (dashboard, export, digest).

**Required changes (additive — no existing field removed or renamed)**
- `PayoffResult` adds: `calculationVersion: string` (`CALC_ENGINE_VERSION`), `hitMaxMonths: boolean`, `warnings: Warning[]` (`NEGATIVE_AMORTISATION`, `BUDGET_BELOW_MINIMUMS`, `MAX_MONTHS_REACHED`, `ZERO_BALANCE_IGNORED`), `inputSnapshot` (normalised inputs).
- When `hitMaxMonths` is true, `debtFreeDate` is `null` — **consumers must not render a date** (dashboard, CSV, print, digest).
- Input validation at engine entry: throw `CalculationInputError` (typed, with field name) for negative/NaN/∞ balance, rate, or minimum; treat zero-balance debts as ignored with a warning.
- Assumptions text (§6.3): result carries `assumptions: string[]` consumed by R-24.

**Test cases:** each warning is emitted under its trigger and not otherwise; version string present and stable; negative inputs throw with field name; cap case returns `hitMaxMonths` true and null date; existing snapshot tests unchanged.

**Acceptance criteria:** UI never shows a payoff date when the cap was hit; all consumers compile and tests pass; no calculation numbers changed (verify with golden file).

---

#### R-22 — Decimal-safe money in the engine (**H6**)

**Source:** H6; Gap §1.5; Blueprint §6.5 · **High / P1** · **Depends on:** R-20, R-21, V-10, V-15 · **Approvals:** AP-16

**Files:** `lib/calculator/engine.ts`, `lib/calculator/money.ts` `[NEW]`, `lib/calculator/__tests__/money.test.ts` `[NEW]`, `lib/calculator/__tests__/rounding.test.ts` `[NEW]`, adapters at consumer boundaries.

**Required changes**
- **Option A (proposal):** internal integer **sen**; rates held as scaled integers (e.g. basis-points × 100); interest computed as an integer expression with `BigInt` where intermediate products can exceed 2⁵³; **one documented rounding point** (monthly interest posting, rounding mode per AP-16).
- **Option B:** `decimal.js` with fixed precision and explicit rounding mode.
- Conversion at boundaries: RM `number`/`numeric` → sen via **string-based parsing**, not `x * 100` on a float (e.g. `1.005`).
- Public API of the engine remains RM-denominated (`number`) so UI/export don't need rewriting; output amounts are exact 2-dp values.
- **Persisted money columns are NOT changed by this item.** If V-10 shows `float`/`real`, raise a separate migration proposal (Blueprint §10.2); do not alter the schema here.
- This item is **behaviour-preserving apart from rounding**: record every difference vs `golden-current.json` in the PR with an explanation.

**Test cases (`rounding.test.ts`; assuming half-up at interest posting, adjust per AP-16)**

| # | Input | Expected |
|---|---|---|
| 1 | balance RM0.01 (1 sen), rate 12% | monthly interest 0.01 sen → rounds to 0 sen; debt clears; no negative |
| 2 | balance RM0.50, rate 12% | interest 0.5 sen → 1 sen (half-up) |
| 3 | balance RM0.05, minimum RM0.05, 0% | cleared in 1 month, exactly 5 sen |
| 4 | balance RM333.33, rate 12% | interest 333.33 sen → 333 sen |
| 5 | balance RM100.00, rate 18% | interest exactly 150 sen |
| 6 | balance RM1,000,000,000.00, rate 24% | no precision loss; interest integer sen; no `NaN` |
| 7 | `1.005`, `0.1 + 0.2`-style inputs | parse to exact sen (101 or per rule, documented), never 100.49999 drift |
| 8 | 600-month run | sum of all payments − interest = original principal, **exactly** (conservation test) |
| 9 | same inputs 100× | byte-identical output (determinism) |

**Acceptance criteria:** no `Math.round(n * 100) / 100` or float accumulation remains in the engine (grep); conservation and determinism tests pass; golden diff documented; `CALC_ENGINE_VERSION` bumped.

---

#### R-23 — Excess-fund rollover and budget-below-minimums rule (**H5**, D-07)

**Source:** H5; Gap §1.5; Blueprint §6.1, §6.4, `OPEN_DECISION` D-07 · **High / P1** · **Depends on:** R-22 · **Approvals:** AP-17; D-07

**Files:** `lib/calculator/engine.ts`, `lib/calculator/__tests__/engine.test.ts`, `lib/calculator/__fixtures__/reference-cases.json`, UI warning surfaces (R-24).

**Proposed monthly payment order (owner must approve — Blueprint §6.4 `OPEN_DECISION`)**
1. Accrue interest on each active debt.
2. Pay each active debt its minimum, **capped at (balance + interest)**.
3. Compute `extra = budget − Σ minimums actually paid`.
4. Apply `extra` to the priority debt, capped at its remaining payable amount.
5. If the priority debt is cleared and `extra` remains, **cascade the remainder to the next priority debt in the same month**, repeating until `extra` is 0 or no debt remains. (This is the H5 fix.)
6. Minimums of debts cleared this month roll into next month's budget availability (existing behaviour, kept).

**D-07 options (owner decides):**
- **(a)** Pay all minimums in full anyway; emit `BUDGET_BELOW_MINIMUMS` warning; show "your stated budget is below your minimum payments". *Proposal — least surprising, no hidden reallocation.*
- **(b)** Scale payments proportionally to the budget; warn.
- **(c)** Refuse to calculate until the budget ≥ Σ minimums.

**Required changes:** implement steps 1–6; implement the chosen D-07 option; emit warnings (R-21); bump `CALC_ENGINE_VERSION`; PR includes a **before/after table** (golden file vs new output) for every golden scenario, with the cause of each difference.

**Test cases**
1. **Mid-month cascade (0% interest):** A: balance 100, min 20; B: balance 500, min 50; budget 200; snowball. Month 1: A paid 100 (20 min + 80 extra), leftover 50 → B receives 50 min + 50 extra = 100 → B = 400. Month 2: B = 200. Month 3: B = 0. **Expected: debt-free in 3 months, total paid 600, interest 0.** (Record what the *old* engine produces in the PR — expected to take longer; do not assume.)
2. Leftover with three debts: cascade passes through two cleared debts into the third in one month.
3. Extra exactly equals priority debt's remaining → nothing cascades; no negative balances.
4. Minimum > remaining balance → payment equals remaining (balance + interest); no overpay.
5. Budget < Σ minimums → behaviour per approved D-07 option; warning present; output deterministic.
6. Budget = Σ minimums → extra = 0; identical to minimum-only schedule.
7. Conservation: Σ payments = Σ principal + Σ interest, exactly (sen).
8. Avalanche cascade respects rate ordering.
9. Equal balances/rates cascade follows the tie-break rule.
10. Reference examples (owner-approved) match exactly.

**Acceptance criteria:** tests 1–10 pass; no budget is silently dropped (property test: for random inputs, `Σ payments + unused = budget` each month, where `unused > 0` only when all debts are cleared); before/after table in PR; owner-approved rule recorded in `docs/decisions/` and Blueprint §6.4 updated.

---

#### R-24 — Assumptions panel, estimate labels, "why this debt"

**Source:** Gap §1.5 ("Assumptions visible in UI — Partial"); Blueprint §5.3, §6.3, §17, §20.6–§20.7 · **Medium / P1** · **Depends on:** R-21, R-23 · **Approvals:** AP-18; D-06 (labelling only)

**Files:** `app/dashboard/page.tsx` and its payoff/summary components `[V]`, `components/assumptions-panel.tsx` `[NEW]`, `app/_components/interest-calculator.tsx`, `app/dashboard/export/page.tsx`, `csv-export-button.tsx`, `lib/calculator/engine.ts` (`priorityReason` field).

**Required changes**
- Label every computed figure (debt-free date, interest, savings) as an **estimate** and link it to a single assumptions panel built from `result.assumptions` + fixed text: monthly interest = balance × annual rate ÷ 12 (approximation); strategy ordering rule; payment order (R-23); rounding; "creditor statements take precedence"; "not financial advice"; BeeBas does not make payments (Blueprint §17).
- D-06 not yet decided → label the method explicitly as a **generic approximation** for all debt types; do not claim product-specific accuracy.
- "Why this debt is prioritised": engine returns `priorityReason` (e.g. "smallest balance" / "highest rate") and UI shows it next to the priority debt.
- When `hitMaxMonths` or `NEGATIVE_AMORTISATION` warnings occur, show a clear message instead of a date.
- Include assumptions text in the print/CSV exports.
- Copy: English, with Malay equivalents for labels per Blueprint §5.4 where the owner provides/approves them; full localisation is parked (R-42).

**Test cases:** component renders every assumption line; each estimate figure has an adjacent label + link (React Testing Library `[V]` if installed — otherwise manual checklist, no new dependency without approval); cap-hit state renders no date; export includes assumptions; snapshot of priority reason for both strategies.

**Acceptance criteria:** Blueprint §20.6 and §20.7 can be demonstrated on a phone-width screen; no estimate appears without a label; owner approved the copy.

---

### Phase 4 — Core journey completion (Blueprint Stage 2)

#### R-25 — Password reset flow (**H11**)

**Source:** H11; Gap §1.2; Blueprint §4.1 item 1, §11.1, §20.1 · **Medium / P1** · **Depends on:** R-03, R-17 · **Approvals:** AP-19

**Files:** `app/(auth)/forgot-password/page.tsx` `[NEW]`, `app/(auth)/reset-password/page.tsx` `[NEW]`, `lib/auth/actions.ts` (add `requestPasswordReset`, `updatePassword`), `app/auth/confirm/route.ts` (support `type=recovery`), `lib/supabase/middleware.ts` (keep both new routes reachable while logged out; `/reset-password` requires the recovery session), login page (add "Forgot password?" link), Supabase dashboard settings (owner action, below).

**Required changes**
- `requestPasswordReset(email)`: call `supabase.auth.resetPasswordForEmail(email, { redirectTo })`; **always** show the same message ("If an account exists, we've sent a link") regardless of whether the email exists (no enumeration); rate-limited (R-17).
- Recovery link uses the token-hash/PKCE-safe path already used for email confirmation: `/auth/confirm?token_hash=…&type=recovery&next=/reset-password` → `verifyOtp` → redirect through `safeRedirectPath`.
- `/reset-password`: requires an authenticated recovery session; `updatePassword(newPassword)` validates against the same policy as signup (AP-19), calls `supabase.auth.updateUser({ password })`, then signs out other sessions where supported and redirects to login with a success message.
- Owner actions in Supabase: add the new redirect URL(s) to the allow-list; ensure the "Reset password" email template uses `{{ .TokenHash }}` link format consistent with the confirm route. (Blueprint §13.1: auth provider may send these.)

**Test cases**
- Unit: password policy validator (too short, empty, same as old if detectable).
- Unit: `next` param goes through `safeRedirectPath` (reuse R-02 cases).
- Manual script (documented in PR): (1) request reset for existing email → email received → link opens reset page → set password → login with new password works, old fails; (2) request for non-existent email → identical UI response, no email; (3) reuse of the same link → rejected; (4) expired link → friendly error with "request a new link"; (5) 6th request within the hour → rate-limited message; (6) logged-in user visiting `/forgot-password` still works.
- Access: `/reset-password` without a recovery session → redirected to `/forgot-password`.

**Acceptance criteria:** Blueprint §20.1 can be demonstrated end-to-end (register → verify → login → reset); no enumeration difference in response/timing beyond noise; link on login page.

---

#### R-26 — Full account data export

**Source:** Gap §1.6 ("Full account data export — Missing"); Blueprint §4.1 item 14, §20.12 · **Medium / P1** · **Depends on:** R-17, R-28 decision (payment fields) · **Approvals:** AP-20; D-05 (fields)

**Files:** `app/api/account/export/route.ts` `[NEW]`, `lib/export/account-export.ts` `[NEW]`, `lib/export/__tests__/account-export.test.ts` `[NEW]`, settings/account page button `[V]`.

**Required changes**
- Authenticated GET returns a JSON file download of **the caller's own** data: profile (name/email/created, **excluding** `stripe_customer_id`, invite codes/tokens, internal flags), debts, payments (if populated), milestones, couple-link status (partner's identity only as already visible to the user; **never** the partner's debts), digest preference.
- Not Pro-gated (AP-20 proposal): data portability for all users. Existing Pro CSV/print features remain Pro.
- Headers: `Cache-Control: no-store`, `Content-Disposition: attachment; filename="beebas-export-YYYYMMDD.json"`. Rate-limited (R-17). No data in logs.
- Derives identity from the session only; no `user_id` parameter.

**Test cases:** user A export contains only A's rows; linked partner's debts excluded; unauthenticated → 401; no secrets/ID fields present (assert key allow-list, not deny-list); 4th request in a day → 429; export of a user with 0 debts → valid JSON; large account (1,000 debts) completes < configured timeout.

**Acceptance criteria:** Blueprint §20.12 satisfied; export schema documented in `docs/` and versioned (`"exportVersion": 1`).

---

#### R-27 — Account deletion process and privacy-policy alignment

**Source:** Gap §1.6 ("Account deletion — Missing; policy claims deletion within 30 days — contradictory"); Blueprint §4.1 item 14, §11.4, §20.13 · **Medium / P1** · **Depends on:** R-26, V-12 · **Approvals:** AP-21 (+ legal review per Blueprint §11.4)

**Files:** `app/privacy/page.tsx` `[V]`, `docs/ops/account-deletion-runbook.md` `[NEW]`, `scripts/admin/delete-user.ts` `[NEW]` (service role, run manually), `app/contact` or support copy `[V]`.

**Required changes (Option B — documented support process; Option A later)**
- Runbook: verify requester controls the registered email → export offered → unlink Couple Mode → cancel Stripe subscription → decide Stripe customer retention (billing-record obligations, owner/accountant input) → delete Supabase auth user (cascade per V-12) → confirm related rows removed → remove from digest → log completion (request date, completion date, **no personal data**) → reply to requester within the policy's 30 days.
- `delete-user.ts`: dry-run by default (`--execute` required), prints row counts per table, refuses to run without a ticket reference, no bulk mode.
- Privacy policy: describe the actual process, the SLA, what is retained (e.g. Stripe invoices; backups until rotation) and where to send requests. Do **not** claim regulatory compliance (Blueprint §11.4).
- Option A (in-app "Delete my account") is a later enhancement; design only after R-26 and owner approval.

**Test cases (staging):** run script `--dry-run` for a seeded user → lists exactly that user's rows; `--execute` → no rows remain in `users`/`debts`/`payments`/`milestones`; partner's account and data untouched and partner's `partner_id` cleared; Stripe subscription cancelled; re-running is a safe no-op; a user with an active Couple link → unlink event recorded (R-16) before deletion.

**Acceptance criteria:** the privacy policy statement is true; one staging deletion rehearsal documented; Blueprint §20.13 satisfied via a documented process.

---

#### R-28 — Payment/balance semantics; stop destructive `markDebtPaid` (D-05)

**Source:** Gap §1.6 (payments table unused; `markDebtPaid` deletes rows); Blueprint §10.3 · **Medium / P2** · **Depends on:** R-04, R-18, D-05 decision · **Approvals:** AP-27, AP-28

**Files:** `markDebtPaid` action (V-07), `app/dashboard/*` queries `[V]`, `supabase/migrations/20261211_debts_archived_at.sql` `[NEW]`, `supabase/tests/debt_archive.test.sql` `[NEW]`, milestone logic for `halfway_point` / `all_debts_paid`, `check_debt_limit()` (counts), exports.

**Required changes**
- **Step 1 (decision only):** owner records D-05 — *manual balance* (payments are history; user also edits balance) vs *ledger* (payments drive balance). Do not build both. UI text must say which.
- **Step 2 (after AP-27, independent of D-05):** replace hard delete in `markDebtPaid` with **archive**: add `debts.archived_at timestamptz null`; every active-debt query, limit trigger, calculation input and dashboard total filters `archived_at IS NULL`; archived debts keep original data for history and exports. User-initiated `deleteDebt` stays a real delete.
- Re-check milestone logic: `all_debts_paid` and `halfway_point` must work from archived + active debts rather than from deleted rows.
- `payments` table: if manual-balance model → add a minimal "record payment" feature **only if** the owner wants it (otherwise leave unused and document); if ledger → separate design document, not in this plan.

**Test cases:** marking a debt paid leaves a row with `archived_at` set; archived debts excluded from totals, schedule and 3-debt limit; `first_debt_paid`, `halfway_point`, `all_debts_paid` still awarded; export includes archived history; partner view excludes/ includes archived per D-14; RLS matrix (R-19) extended to the new column; migration is additive (no existing row changes).

**Acceptance criteria:** no user financial history destroyed by "mark as paid"; D-05 recorded; Blueprint §10.3 satisfied. **Rollback:** column is nullable and additive; revert app code first, then (optionally) drop column.

---

#### R-29 — "Data last updated" indicator

**Source:** Gap §1.6 (progress dashboard — "last updated" missing); Blueprint §5.3 · **Low / P2** · **Depends on:** R-24 · **Approvals:** —

**Files:** `app/dashboard/page.tsx` `[V]`, `debts.updated_at` (confirm column exists, V-02), date formatting helper `[V]`.

**Required changes:** show "Balances last updated: <date>" using the most recent `debts.updated_at` (or, once R-28 exists, latest payment/balance change), formatted in `Asia/Kuala_Lumpur` (Blueprint §5.4); nudge text if > 35 days old. "Progress since last update" requires history that does not exist yet → explicitly deferred until D-05/R-28 provides snapshots.

**Test cases:** formatter converts a UTC timestamp near midnight to the correct MYT date (e.g. `2026-12-01T17:00Z` → 2 Dec MYT); no debts → no indicator; stale-data message at 36 days, not at 30.

**Acceptance criteria:** indicator visible on dashboard; timezone correct.

---

#### R-30 — Monthly digest corrections

**Source:** Gap §1.4 (Pro-feature gating: digest excludes lifetime/planner), §1.9 (schedule, no send status); Blueprint §13.1, §13.2 · **Medium / P1** · **Depends on:** R-06, V-13 · **Approvals:** AP-22, AP-28

**Files:** `app/api/cron/monthly-digest/route.ts`, `vercel.json`, `supabase/migrations/20261212_digest_sends.sql` `[NEW]`, `lib/email.ts`, `app/unsubscribe`.

**Required changes**
1. **Opt-in check first (V-13):** Blueprint §13.1 requires *explicit opt-in* for non-essential digests; the audit says "opt-out ✅". If `digest_enabled` defaults to true, that is a conflict — **do not widen the audience until the owner decides** (AP-22).
2. Replace `subscription_status = 'pro'` filter with `isPaidStatus` (R-06) so `pro_lifetime` (and planner if applicable) receive a Pro feature they paid for — **only after** step 1 is resolved.
3. Schedule: `0 8 1 * *` runs 08:00 UTC = **16:00 MYT** (Malaysia has no DST). For ~08:00 MYT use `0 0 1 * *` (00:00 UTC). Owner to confirm preferred time.
4. Table `digest_sends (user_id, period text 'YYYY-MM', status 'sent'|'failed'|'skipped', attempts int, last_error, sent_at, unique(user_id, period))`; cron inserts/claims before sending (idempotent), retries failed rows up to N times, never sends twice for a period. Replaces/augments `digest_last_sent`.
5. Skip deleted/disabled/unverified-email users; subject line stays generic (already compliant); body continues to avoid unnecessary detail.
6. Verify unsubscribe-token mechanism (V-13): token must be unguessable and tied to one user (no IDOR).

**Test cases:** `pro_lifetime` + opted-in user included (after AP-22); non-paid user excluded; user with `digest_enabled=false` excluded; running the job twice in one period sends once; a failed send is retried and not duplicated; missing/invalid `CRON_SECRET` → 401; unsubscribe link for user A cannot change user B; time computed in MYT for period key.

**Acceptance criteria:** audience matches approved rule; no duplicate sends; per-user send status recorded; schedule matches the owner's chosen MYT time.

---

#### R-31 — Milestone streak values: decide, don't mislead

**Source:** Gap §1.4 (`streak_3/6/12_months` never awarded) · **Low / P3** · **Depends on:** — · **Approvals:** owner choice (implement later vs leave dormant)

**Files:** UI/marketing copy listing badges `[V]`; no migration.

**Required changes:** confirm no page, pricing text, or digest promises streak badges. Postgres enum values cannot be dropped cleanly — **leave the unused enum values** and do not advertise them. If the owner wants streaks, create a separate item with a defined "streak" rule (needs a payment/update event history — depends on R-28).

**Test cases:** grep for "streak" in copy → none promised; existing milestone awarding tests unchanged.

**Acceptance criteria:** no user-facing promise of an unimplemented badge.

---

#### R-32 — Unverified market claims

**Source:** Gap §1.10 ("Malaysia's #1", "200+ users"); Blueprint §15.2, §15.3 · **Medium / P1** · **Depends on:** — · **Approvals:** AP-23

**Files:** landing page `app/page.tsx` `[V]`, `app/about` `[V]`, `app/pricing/page.tsx`, blog pages containing household-debt or competitor statistics `[V]`, JSON-LD/metadata.

**Required changes:** grep for "#1", "200+", "no competitor", household-debt statistics, testimonials, ratings. For each: **remove**, or replace with a statement supported by a dated authoritative source recorded in `docs/research/claims.md` `[NEW]`. Do not invent replacement numbers. Ensure structured data contains no fabricated ratings/reviews.

**Test cases:** automated check (script in CI, advisory): fails if banned phrases from `docs/research/banned-claims.txt` appear in `app/`; manual review list in PR.

**Acceptance criteria:** every remaining statistic or superlative has a dated source in `docs/research/claims.md`.

---

#### R-33 — Ads placement (D-04)

**Source:** Gap §1.10 (`AdBanner` inside authenticated Free dashboard); Blueprint §14.2 · **Low / P2** · **Depends on:** D-04 · **Approvals:** D-04

**Files:** dashboard (`AdBanner` slots mid/bottom), `PublicAdBanner`, `debt-form.tsx`.

**Required changes:** *Interim (no decision needed):* confirm no ad slot sits adjacent to debt-entry forms or the payoff-result block (Blueprint §14.2). *After D-04:* if "public pages only" → remove `AdBanner` from authenticated dashboard; if "keep" → record conditions (placement, performance budget, labelling as advertising).

**Test cases:** render dashboard as Free user → ad slots absent/present per decision; Pro user → no ads; ad container never rendered inside the debt form component.

**Acceptance criteria:** D-04 recorded; behaviour matches.

---

#### R-34 — Entitlement architecture — design record only

**Source:** Gap §1.3 ("Entitlement schema — Missing/Contradictory"); Blueprint §7.4, §8.2, §21 Stage 4 · **Medium / P2** · **Depends on:** R-06…R-12 merged · **Approvals:** AP-26

**Files:** `docs/decisions/ADR-entitlements.md` `[NEW]`. **No code or migration in this item.**

**Required deliverable (design, for owner approval)**
- Target model: `billing_customers`, `billing_subscriptions`, `billing_events` (exists after R-11), `entitlements` (effective, derived), `entitlement_grants` (source: `own_subscription` | `lifetime` | `planner` | `couple_grant`), `plan_definitions`/server config (limits: debts, clients, export, couple).
- Keep `users.subscription_status` as a **derived cache** during migration (gap §1.3 recommendation) so existing UI/RLS/triggers keep working.
- Migration plan: expand (new tables, backfill from R-05 report + Stripe) → dual-write → switch reads (`check_debt_limit()`, UI, digest, export) → contract. Rollback at each step.
- How Couple grants work after the change: separate grant row, removed on unlink, never touching purchased sources; behaviour when inviter loses Pro (resolve the R-10 limitation).
- Explicit list of every consumer of `subscription_status` (from V-06).

**Acceptance criteria:** ADR reviewed and approved or rejected by the owner; implementation (if approved) becomes a *new* plan, not part of this one.

---

### Phase 5 — Operations

#### R-35 — Error monitoring (Sentry or equivalent)

**Source:** H12; Gap §1.11; Blueprint §16.3 · **Medium / P2** · **Depends on:** R-03 · **Approvals:** AP-24

**Files:** `package.json` (`@sentry/nextjs` if approved), `sentry.*.config.ts` `[NEW]`, `instrumentation.ts` `[NEW]/[V]`, `next.config.*`.

**Required changes:** init with `sendDefaultPii: false`; `beforeSend`/`beforeBreadcrumb` scrub request bodies, form fields, headers (`authorization`, `cookie`, `stripe-signature`), URLs with tokens (`/invite/*`, `/auth/confirm`, `/unsubscribe`); never attach debt data; tag webhook failures and cron failures; separate DSN/environment per Vercel environment; sourcemap upload only if the owner accepts it.

**Test cases:** unit test the scrub function with fixtures (token in URL, balance in body, cookie header) → all redacted; deliberately thrown error in preview → event arrives without payload data; webhook failure path emits an event.

**Acceptance criteria:** exceptions from server actions, route handlers, webhook and cron appear in Sentry with no financial or credential data.

---

#### R-36 — Backup / restore runbook and drill

**Source:** Gap §1.11; Blueprint §11.5, §16.4, §20.15 · **Medium / P1** · **Depends on:** — (start early) · **Approvals:** AP-25

**Files:** `docs/ops/backup-restore.md` `[NEW]`, `docs/ops/incident-response.md` `[NEW]`.

**Required changes:** record the Supabase plan tier, backup retention, PITR availability; step-by-step restore procedure into a **separate** Supabase project; migration/deployment rollback procedure; minimal incident response (who, how to disable signup/checkout/couple via env flags, how to rotate Stripe/Supabase/Resend keys, user-notification template); recovery objectives (RPO/RTO) the owner accepts.

**Test cases:** one **restore drill** performed and logged (date, duration, what was verified: row counts, RLS still enabled, a login works).

**Acceptance criteria:** runbook exists; one successful drill recorded; Blueprint §20.15 backup basics satisfied.

---

#### R-37 — Release checklist, environment separation, secret-leak guard, OAuth check

**Source:** Gap §1.1 (service-role leakage not audited), §1.2 (Google OAuth), §1.11 (environments, release checklist); Blueprint §16.1, §16.4 · **Low / P2** · **Depends on:** R-03, R-19 · **Approvals:** —

**Files:** `.github/pull_request_template.md` (extend from R-03), `docs/ops/release-checklist.md` `[NEW]`, `scripts/check-bundle-secrets.mjs` `[NEW]`, `lib/supabase/admin.ts` (add `import 'server-only'`), `docs/ops/environments.md` `[NEW]`.

**Required changes**
- PR template implements Blueprint §16.4 (migrations reviewed, RLS matrix updated for any new table, webhook behaviour, calculation regression, backup status, env vars, monitoring, legal pages, mobile check, rollback).
- Bundle guard: after `next build`, scan `.next/static` for `SUPABASE_SERVICE_ROLE_KEY` value patterns/name, `sk_live_`, `sk_test_`, `whsec_`, `re_`; fail CI on match. Make `admin.ts` `server-only` so client imports fail at build.
- Document Local / Preview / Production separation (distinct Supabase projects and Stripe test vs live keys) and confirm in Vercel settings (owner action).
- Verify Google OAuth provider enabled and redirect URLs correct in production (owner action; record result).

**Test cases:** plant a fake key string in a client component on a scratch branch → guard fails; importing `admin.ts` from a `'use client'` file → build error; checklist rendered in new PRs.

**Acceptance criteria:** guard runs in CI; environments documented; OAuth check recorded.

---

#### R-38 — Blog automation: locate or mark not-implemented

**Source:** Gap §1.9 (`VERIFY_EXISTING_IMPLEMENTATION`); Blueprint §13.3 · **Low / P3** · **Depends on:** — · **Approvals:** owner to say where it lives, or confirm it does not exist

**Required changes:** ask the owner whether the biweekly GitHub Actions pipeline exists in another repo. Record the answer in the verification log and Blueprint §13.3 status. **Do not build it.** If it exists elsewhere, confirm it only opens PRs and never auto-publishes (Blueprint §13.3 last line).

**Acceptance criteria:** status recorded; no workflow added by this plan.

---

### Phase 6 — Parked / decision-dependent (do not start)

| ID | What it would be | Preconditions | Notes for the executor |
|---|---|---|---|
| R-39 | Enforce D-03: if "block edits after cancellation" → add `BEFORE UPDATE` guard (or RLS `WITH CHECK`) for non-paid statuses, with an allow-list for deletes and export; if "allow" → document and keep | D-03 decided; R-09 merged | Tests: cancelled user with 5 debts — UPDATE denied/allowed per decision; DELETE always allowed; export always allowed |
| R-40 | Lifetime "first 100" cap | D-09 decided. If active: server-side count of lifetime purchasers (+ in-flight sessions) checked at checkout creation under a lock; webhook re-checks; sold-out message on pricing. If ended: remove the offer from pricing/env | Race condition test required: 2 concurrent checkouts at count 99 |
| R-41 | Planner module | D-02, D-11, planner interviews (Blueprint §9.3/§14.5), R-13, R-19, consent/audit design | Entitlement per R-34. Must have its own acceptance criteria and security tests (Blueprint §20 last paragraph) |
| R-42 | BM/EN UI localisation | AP-29 approved (2026-12-19, Option 1: next-intl, en default + ms, as-needed) | Separate plan: `docs/remediation/R-42-i18n-plan.md`; UI only, blog prose/emails out of scope; phased (product UI → marketing) |
| R-43 | Public calculator scope | D-13 decision (today: single-debt interest widget only) | Any expansion must reuse the engine after R-20–R-23 |
| R-44 | Welcome / trial-ending customer emails | D-01 decision | Uses R-11 `billing_events`; opt-in rules per Blueprint §13.1 |

---

## 8. Cross-cutting rules

1. **Definition of done (every item):** acceptance criteria met; tests added and green in CI; no unrelated changes; PR report complete; Blueprint/decision record updated if a decision was made; migrations tested locally/staging with rollback noted.
2. **Migration conventions:** additive first (expand/contract); `CREATE OR REPLACE FUNCTION` must start from the **current deployed body**; every `SECURITY DEFINER` function sets a fixed `search_path` and has explicit `GRANT/REVOKE`; every new table has RLS enabled in the same migration and a matrix file (R-19) in the same PR.
3. **Logging:** no balances, debt names, tokens, emails (beyond what is unavoidable) or Stripe payloads in application logs (Blueprint §11.3).
4. **Dependencies:** none added without an `AP-xx`. Currently proposed: `zod` (AP-14), `decimal.js` (AP-16 option B only), Sentry (AP-24), KV vendor (AP-13 option 2 only). Test tooling (pgTAP via Supabase CLI) is dev-only.
5. **Data safety:** no production writes by the executor. Corrections arising from R-05 are manual, per-user, owner-approved, and logged.
6. **Scope discipline:** do not start Phase 6 items; do not "improve" nearby code; record observations in the PR.

---

## 9. Traceability

### 9.1 Gap report → work items

| Gap report ref | Finding | Work item(s) |
|---|---|---|
| H1 | Success page defaults to `free`, no ownership check | R-06, R-07 |
| H2 | `/api/stripe/sync` downgrades lifetime | R-06, R-08 |
| H3 | `link_couple`/`unlink_couple` overwrite entitlement | R-05, R-10 (R-34 durable) |
| H4 | `check_debt_limit()` ignores `cancelled` | R-09 (R-39 for D-03) |
| H5 | Excess extra payment dropped | R-20, R-23 |
| H6 | Float money in engine | R-20, R-22 |
| H7 | Planner RLS lacks `WITH CHECK`; `client_id` injection | R-13, R-19 |
| H8 | Invite codes plaintext/no expiry/no rate limit | R-15, R-17 |
| H9 | No couple audit; all-or-nothing sharing | R-16 |
| H10 | Webhook idempotency, event log, missing lifecycle events | R-11, R-12 |
| H11 | Password reset missing | R-25 |
| H12 | No CI, monitoring, backup | R-03, R-35, R-36, R-37 |
| §1.1 AGENTS.md missing | | R-01 |
| §1.1 Validation library missing | | R-18 |
| §1.1 Server-only secrets not bundle-audited | | R-37 |
| §1.2 Email verification / open-redirect uncommitted | | R-02 |
| §1.2 Route protection for `/checkout/success`, `/unsubscribe` | | R-07, R-30 |
| §1.2 Google OAuth prod verification | | R-37 |
| §1.2 Rate limiting on auth | | R-17 |
| §1.3 Planner RLS | | R-13 |
| §1.3 Partner reads full `users` row | | R-14 |
| §1.3 Invite RPCs (hash/expiry) | | R-15 |
| §1.3 Cross-user access tests | | R-04, R-19 |
| §1.3 Migration hygiene / uncommitted `20260815` | | R-02 |
| §1.3 Entitlement schema | | R-34 |
| §1.3 Partner cannot read payments/milestones (consistency) | | R-16 (D-14) |
| §1.4 Trial (D-01) | | R-12 note, R-44, decision D-01 |
| §1.4 Webhook idempotency; lifecycle events | | R-11, R-12 |
| §1.4 Success-page entitlement; `pro` vs `pro_lifetime` | | R-06, R-07 |
| §1.4 `/api/stripe/sync` | | R-08 |
| §1.4 Cancellation + trigger | | R-09, R-39 |
| §1.4 Lifetime cap (D-09) | | R-40 |
| §1.4 Planner pricing | | R-41 (parked) |
| §1.4 Digest excludes lifetime/planner | | R-30 |
| §1.4 Streak milestones | | R-31 |
| §1.5 Rollover, 600-month flag, versioning, validation, tests, assumptions UI | | R-20, R-21, R-23, R-24 |
| §1.5 Decimal-safe money | | R-22 |
| §1.5 D-07 budget < minimums | | R-23 |
| §1.6 Payments table unused / D-05 / `markDebtPaid` deletes | | R-28 |
| §1.6 Progress dashboard "last updated" | | R-29, R-24 |
| §1.6 Full export | | R-26 |
| §1.6 Account deletion vs privacy policy | | R-27 |
| §1.7 Accept/leave/entitlement; audit; expiry; grant model | | R-10, R-15, R-16, R-34 |
| §1.8 Planner UI/consent/audit/isolation | | R-13, R-19; rest R-41 (parked) |
| §1.9 Digest filter/schedule/status | | R-30 |
| §1.9 Duplicate payment emails | | R-07, R-11 |
| §1.9 Trial-ending/welcome emails | | R-44 (parked) |
| §1.9 Blog automation | | R-38 |
| §1.9 Contact form rate limiting | | R-17 |
| §1.10 Public calculator scope | | R-43 (parked) |
| §1.10 Privacy policy mismatch | | R-27 |
| §1.10 Market claims | | R-32 |
| §1.10 BM/EN localisation | | R-42 (parked), R-24 (labels) |
| §1.10 Ads (D-04) | | R-33 |
| §1.11 CI, calculation tests in CI | | R-03 |
| §1.11 Monitoring | | R-35 |
| §1.11 Environments/secrets | | R-37 |
| §1.11 Backup/restore | | R-36 |
| §1.11 Release checklist | | R-37 |
| §3 D-01…D-14 | Owner decisions | §5.1 table + `docs/decisions/` (R-01) |

### 9.2 Blueprint §20 acceptance criteria → work items

| §20 criterion | Satisfied by |
|---|---|
| 1. Register, verify, sign in, reset password | R-25 (+ R-02, R-17) |
| 2. Create and manage own debts | Existing; R-18 hardening |
| 3. No access to another user's debts | R-13, R-14, R-19 |
| 4. Snowball and avalanche from documented assumptions | R-21, R-23, R-24 |
| 5. Reproducible outputs with regression tests | R-20, R-22, R-23 |
| 6. Understand why a debt is prioritised | R-24 |
| 7. Estimated interest/timing with caveats | R-24 |
| 8. Free limits enforced server-side | R-09 (+ R-18) |
| 9. Pro granted/revoked from trusted billing state | R-06, R-07, R-08, R-10, R-12 |
| 10. Webhooks verified and idempotent | R-11 |
| 11. Mobile screen sizes | Not covered by the gap report — add a manual responsive check to R-37 checklist |
| 12. Data export or documented process | R-26 |
| 13. Account deletion process | R-27 |
| 14. Privacy, terms, calculation disclaimers | R-27, R-32 (policy truthfulness); disclaimers already implemented |
| 15. Backup, monitoring, incident basics | R-35, R-36 |

---

## 10. Recommended first three actions for the owner

1. **Approve or amend** AP-01, AP-03, AP-04, AP-05, AP-07 — these unlock all P0 billing work (R-05 → R-10).
2. **Run or authorise** the read-only R-05 queries so the real number of affected users is known before any correction.
3. **Decide D-07 and AP-17** (payment order) early — they are the only calculation decisions blocking R-23, and the calculation trust work (Phase 3) can run in parallel with Phase 1.

---

*This plan changes no code, data, billing, auth, RLS, or calculation behaviour by itself. It becomes binding only for items whose approvals are recorded under `docs/decisions/`.*
