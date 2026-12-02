# AGENTS.md — Agent rules for BeeBas

## Governing documents (read before any change)

1. **`BEEBAS_BLUEPRINT_V2.md`** — product & technical specification (single source of truth for *what* BeeBas should be).
2. **`BEEBAS_REMEDIATION_PLAN_V1.md`** — execution plan for closing the gap between code and blueprint (what to change, in what order, what needs owner approval).
3. **`GAP_REPORT_V2.md`** — audit evidence (where code differs from the blueprint).

If implementation and the Blueprint conflict, **stop and report the conflict** before making destructive changes (Blueprint §1.1).

## Working rules (Blueprint §1.3)

1. Read the Blueprint section cited by the task, the remediation work item, and every file it lists.
2. Inspect current implementation, migrations, tests, environment configuration, and deployment setup before editing.
3. Keep changes scoped to one work item. Do not bundle items. Do not start an item whose dependencies are not merged.
4. Do not rewrite working systems simply to match a preferred pattern.
5. Do not change production data, billing behaviour, authentication, RLS, or financial calculations without tests and an explicit migration plan.
6. For financial calculations, show formulas, assumptions, edge cases, and test cases.
7. Do not implement future roadmap items (remediation Phase 6) opportunistically.
8. Migrations: append-only, new dated file, never edit an applied migration. Test locally/staging first. Production application requires explicit owner approval (AP-28).

## Standard checks (run before every PR)

```bash
npx tsc --noEmit        # typecheck (after R-03 adds the script, use: npm run typecheck)
npm run lint
npx vitest run
npm run build
# DB items (after R-04):
supabase test db
```

## Never do

- Never write to production data or apply migrations to production from this repo without owner approval (AP-28).
- Never edit a migration that has already been applied.
- Never assign `users.subscription_status` outside the approved modules (webhook + `lib/billing/` mapping — see remediation R-06/R-07).
- Never use binary floating-point for money in the calculation engine (use integer sen / decimal-safe maths — R-22).
- Never add a new runtime dependency without an recorded approval (`AP-xx`) in `docs/decisions/`.
- Never log balances, debt names, tokens, emails, or Stripe payloads.
- Never auto-publish blog or financial content.

## Decisions

Owner decisions live under `docs/decisions/` (see `docs/decisions/README.md`). Items marked `OPEN_DECISION` in the Blueprint or `AP-xx` / `D-xx` in the remediation plan must be recorded there before the related work is implemented.

## Verification log

Answers to the remediation plan's V-01…V-15 facts: `docs/remediation/verification-log.md`.
