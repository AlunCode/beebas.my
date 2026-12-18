# R-41 — Planner module: scope proposal (for owner review)

**Status:** Proposal — not implemented. Blocked until the two owner inputs below are resolved.

## Why R-41 is still parked

Per the remediation plan Phase 6 table, R-41 preconditions are:
- D-02 decided ✅ (Planner limit: 20 clients)
- D-11 decided ✅ (Planner is a paid feature)
- R-13 merged ✅ (planner `WITH CHECK` RLS)
- R-19 merged ✅ (RLS coverage matrix tests pass)
- R-34 approved ✅ (entitlement design record, AP-26)
- **Planner interviews (Blueprint §9.3 / §14.5) ❌** — owner input needed
- **Consent / audit design ❌** — owner input needed
- R-41 acceptance criteria + security tests (Blueprint §20 last paragraph) ❌ not written

## What R-41 would build (once unblocked)

A "Planner" seat (paid, `planner_monthly` / `planner_annual` status, `role: 'planner'`) that lets a financial planner manage a bounded set of client debt plans (cap: 20 clients, D-02). This is **new product functionality**, intentionally deferred to Phase 6.

### Scope boundaries (from plan §0 / Blueprint §12.3)
- No repo reorganisation or rewrite.
- No BM/EN localisation (R-42, separate).
- No public-calculator expansion (R-43, separate).
- New strings stay in English with BM labels where Blueprint §5.4 needs them.

### Proposed deliverables (draft, needs owner sign-off)

1. **Planner entitlement & limits** (builds on R-34 `entitlement_grants` source `planner` + `plan_definitions`):
   - `role = 'planner'` on `users` when a planner subscription is active.
   - 20-client cap enforced server-side (analogous to R-40's advisory-lock pattern) on `clients` INSERT.
   - Planner can only touch `debts`/`payments`/`milestones` where `client_id` references one of their own `clients` rows (R-13 policies already guard this).

2. **Planner UI surface** (minimal MVP):
   - Client roster list (name, debt count, last payoff date).
   - Per-client read-only view of the client's payoff plan (no debt data mutation by planner — confirm with owner whether planner can edit).
   - Upgrade/downgrade path for planner seats (reuses R-06/R-07 webhook + Stripe).

3. **Consent & audit design** (the open owner input):
   - Client consent flow: how a client opts into sharing their debts with a planner (invite-like token, expiry, revocable).
   - Audit trail: `sharing_audit_events` (already exists per R-16) extended for planner access (who viewed which client's debts, when).
   - Data visibility: planner sees client debts/milestones but NOT billing/stripe columns (R-14 narrows `users` row access).

4. **Tests** (per Blueprint §20 last paragraph — planner needs its own acceptance + security tests):
   - pgTAP: planner cannot see another planner's clients; planner cannot mutate a client's debts outside their roster; client revokes planner access → immediate 0 rows.
   - vitest: planner limit enforcement, entitlement resolution for `planner_monthly`/`planner_annual`.

### What I need from you (owner) to unblock implementation

1. **Planner interviews (Blueprint §9.3 / §14.5):** What does a planner actually do in the app? (View-only? Edit client debts? Create plans for clients? Send payoff reports?) This shapes the UI scope and RLS policies.
2. **Consent model:** How does a client grant/revoke planner access? (Invite token? Code? Direct link?) Is consent per-client or all-or-nothing?
3. **Audit granularity:** Log planner views? Edits? Both? Retention period?
4. **Pricing:** planner_monthly / planner_annual price points (reuse existing Stripe prices or new ones?).

### If you approve the scope

I'll record the decisions under `docs/decisions/` (e.g. D-16 planner consent, D-17 planner scope), then R-41 becomes a regular work item: migration + RLS + UI + tests, verified with `supabase test db` + vitest + typecheck + lint + build.

## Other ready-to-do work (can start now)

While awaiting your R-41 inputs, these items are **unblocked** (decisions approved, dependencies met):

| Item | What | Blockers | Priority |
|------|------|----------|----------|
| R-32 | Remove/replace unverified market claims; add `docs/research/claims.md` + `banned-claims.txt` | None (AP-23 approved) | P1 |
| R-33 | Verify ads not adjacent to debt forms/payoff block; add placement tests | None (D-04 approved: keep in Free dashboard) | P2 |
| R-35 | Add `@sentry/nextjs`, scrub config, `instrumentation.ts` | None (AP-24 approved; adds dependency) | P2 |
| R-37 | Release checklist PR template, bundle secret guard, environments doc | None (approvals "—"; depends on R-03, R-19 done) | P2 |

Partially blocked:
- R-30 (digest): AP-22 approved but needs V-13 — confirm `digest_enabled` default (opt-in vs opt-out) before widening audience.
- R-36 (backup): AP-25 approved but needs owner to confirm Supabase plan tier / PITR with Supabase.
- R-41 (Planner): see above.

**Recommendation:** start R-32 (P1, docs-only, no dependency risk) while you consider the R-41 inputs. Shall I begin R-32?
