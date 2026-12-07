## Summary

<!-- What changed and why. Link the remediation work item (e.g. R-03) or issue. -->

## Work item / approvals

- Work item ID:
- Approvals referenced (`AP-xx` / `D-xx`, with date decided): N/A if none

## Changes

- Files changed:
- Migrations added (append-only, never edit applied migrations):

## Tests

- Tests added (names):
- Results: `tsc` · `lint` · `vitest` · `build` · `check:claims` · `check:bundle` · (`supabase test db` if DB item)
- [ ] New/changed user-data table has an RLS matrix file (`docs/testing/rls-matrix.md`) — required by R-19
- [ ] If billing/webhook touched: entitlement behaviour re-checked (allow-list writers only; `check-entitlement-writes` green)
- [ ] If the calculation engine touched: regression tests green (`vitest` engine suites) — no money-format drift (R-22)

## Release readiness (Blueprint §16.4 / R-37)

- [ ] Migrations reviewed (append-only; tested locally; **production apply still needs AP-28 approval**)
- [ ] Env vars: new/changed keys listed below — set in Vercel (preview + production) before merge
- [ ] Monitoring: Sentry tags/alerts relevant to this change reviewed (R-35)
- [ ] Backup status: schema-affecting change? drill/backup note recorded (`docs/ops/backup-restore.md`)
- [ ] Legal pages unaffected or reviewed (`/privacy`, `/terms`, disclaimers)
- [ ] Mobile viewport spot-checked for UI changes
- [ ] Rollback plan stated (below)

## Before / after behaviour

<!-- Mandatory for behaviour changes (e.g. R-22, R-23). -->

## Rollback

<!-- Mandatory if this PR adds a migration. How to reverse. -->

## Observed, not fixed

<!-- Unrelated issues noticed during this work. -->
