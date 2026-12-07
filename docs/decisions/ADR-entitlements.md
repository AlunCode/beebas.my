# ADR — Entitlement architecture (R-34)

**Status:** ACCEPTED — approved by the owner (AP-26, 2026-12-05)
**Date:** 2026-12-05
**Context:** Gap §1.3 (entitlement schema missing/contradictory), Blueprint
§7.4, §8.2, §21 Stage 4. Builds on the shipped foundations R-06…R-12
(single writer webhook, couple grants, idempotent billing events, lifecycle
auto-revoke) and R-10's recorded limitation.
**Scope:** design record ONLY — no code, no migration. Implementation is a
**new plan** outside BEEBAS_REMEDIATION_PLAN_V1, per AP-26.

## 1. Problem

Entitlements live implicitly in `users.subscription_status` (one enum
column) plus behaviours scattered across the webhook, two couple RPCs and
a CI guard. That works today but cannot express: multiple simultaneous
sources (own subscription + couple grant), per-plan limits (debts/clients/
export/couple) as data, or "inviter loses Pro" without touching purchases.

## 2. Target model

| Table | Responsibility |
|---|---|
| `billing_customers` | Stripe customer ↔ user (1:1) |
| `billing_subscriptions` | Stripe subscription state (status, period, price → plan) |
| `billing_events` | Webhook idempotency ledger (**exists — R-11**) |
| `entitlement_grants` | One row per **source** granting entitlement: `source ∈ {own_subscription, lifetime, planner, couple_grant}` + `source_ref` (sub/checkout id) + `granted_by` (for `couple_grant`) + active window |
| `entitlements` (view) | **Effective** entitlement per user = derived from active grants; maps to a plan definition |
| `plan_definitions` (server config) | Limits per plan: max debts, max clients, export/couple/digest flags — code-configured first (no table until Stage 4 needs it) |

**Effective-entitlement rule:** any active grant confers its plan;
purchased sources (`own_subscription` / `lifetime` / `planner`) always beat
`couple_grant`; multiple grants never reduce features (max-join).

## 3. Derived cache — keep `users.subscription_status`

Per Gap §1.3 recommendation, the column **stays** as a **derived cache**
written by the same code path that writes grants. All existing readers
(UI, helpers, trigger, digest) keep working unchanged until each is
switched deliberately. The CI guard (`check-entitlement-writes.mjs`)
stays authoritative over the cache.

## 4. Migration plan (expand → dual-write → switch reads → contract)

| Step | Change | Rollback |
|---|---|---|
| 1. Expand | Create `entitlement_grants` (+ view). Backfill from `users.subscription_status` + R-05 recon report + Stripe (one grant per user: `own_subscription`/`lifetime`/`planner`; `couple_invitee=true` → `couple_grant` with `granted_by = partner_id`). **No existing row updated.** | `DROP` the new objects (additive only) |
| 2. Dual-write | Webhook, `link_couple`/`unlink_couple` and checkout write grants **and** the cache (one helper, one transaction). Reconcile job compares both nightly (report-only). | Stop writing grants; cache unaffected |
| 3. Switch reads one consumer at a time | Order: `check_debt_limit()` → digest audience → `isPro`/helpers → checkout cap → UI gates. Each switch its own PR + tests. | Revert the consumer to the cache |
| 4. Contract | Only after all reads moved: cache stays as perf/debug affordance; guard rewritten for grants | n/a |

Every step reaches production **only with explicit owner approval
(AP-28 global rule)**.

## 5. Couple grants after the change

- `link_couple` creates a `couple_grant` row (`granted_by = inviter`);
  `unlink_couple` deactivates **only that row** — purchased grants are
  structurally untouchable (implements R-10's "remove a grant, never a
  purchase" as schema rather than convention).
- **Inviter loses Pro (R-10 limitation, resolved):** the invitee's
  `couple_grant` stores `granted_by`; its effectiveness is evaluated as
  "the inviter still has an active purchased source" — when the inviter's
  subscription ends or is refunded (R-12 lifecycle events), the dependent
  grant stops resolving **without any write to the invitee**. If the
  invitee has their own purchased grant it keeps working (max-join rule).
- Partner visibility rules (D-14) are untouched — RLS shares identity via
  `get_partner_profile()` only (R-14).

## 6. Consumer inventory of `subscription_status` (V-06 + grep, 2026-12-05)

**Writers (allow-listed):**

1. `app/api/stripe/webhook/route.ts` — sole trusted app writer (R-06/R-07): `pro`, `cancelled`, `pro_lifetime`
2. SQL RPCs `link_couple` / `unlink_couple` (`20260813_couple_link_rpc.sql`)
3. `scripts/admin/delete-user.ts` (R-27) — reverts a couple grant before deletion
4. Migrations, via the approved flow only (AP-28)

**Readers / consumers:**

- `lib/auth/get-user.ts` — `isPro` / `isLifetime` / `isPlanner` (dashboard, pricing, DigestSettings, badges, export/print gating)
- `app/checkout/success/page.tsx` — `isPaidStatus` poll after checkout
- `app/pricing/page.tsx` — current-plan display
- `app/actions/debts.ts` — milestone award gating (paid allow-list)
- `app/api/cron/monthly-digest/route.ts` — audience (R-30: `neq free` + `isPaidStatus`)
- `app/api/stripe/checkout/route.ts` — lifetime first-100 cap count (D-09)
- SQL `check_debt_limit()` — free-plan 3-debt trigger (AP-06 allow-list)
- SQL `lookup_inviter` / `get_partner_profile` — partner sees entitlement state
- `lib/billing/entitlement-status.ts` — the single mapping every app reader should use
- CI `check-entitlement-writes.mjs` + AGENTS.md rule + pgTAP (`debt_limit`, `couple_entitlement`, RLS matrix) + vitest billing suites
- Legacy: `app/api/stripe/sync/route.ts` exists but has **no caller in repo** (V-05 — owner to confirm external callers; candidate for deletion before switch-reads)

## 7. Explicit non-goals (this ADR)

- No implementation work, no migration, no Stage-4 planner expansion.
- No change to prices, Stripe products, or current user-facing behaviour.
- `plan_definitions` stays code-side config until planner plans ship (D-02 open).