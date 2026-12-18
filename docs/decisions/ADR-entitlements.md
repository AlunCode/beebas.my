# ADR-Entitlements: Entitlement Architecture (R-34)

**Status:** Design record only — for owner approval (AP-26). No code or migration in this item.

**Date:** 2026-12-18

**Owner approval:** Munir (AP-26 approved 2026-12-18 — design record APPROVED)

**Affected Blueprint sections:** §7.4, §8.2, §21 Stage 4

**Migration/compat impact:** Future migrations (not in this plan): `billing_customers`, `billing_subscriptions`, `entitlements`, `entitlement_grants`, `plan_definitions`.

**Test impact:** None (design document).

**User-communication impact:** None.

**R-34 status:** APPROVED (design record only — no code or migration). Implementation, if the owner proceeds, becomes a new plan, not part of this one.

---

## Target Model

Keep `users.subscription_status` as a **derived cache** during migration (gap §1.3 recommendation) so existing UI, RLS, and triggers keep working. New tables:

| Table | Purpose |
|-------|---------|
| `billing_customers` | One row per Stripe customer (source: Stripe) |
| `billing_subscriptions` | One row per Stripe subscription (source: Stripe) |
| `billing_events` | Already exists after R-11 |
| `entitlements` | Effective, derived entitlement per user (paid, free, cancelled) |
| `entitlement_grants` | Source of entitlement: `own_subscription` \| `lifetime` \| `planner` \| `couple_grant` |
| `plan_definitions` | Server config: limits (debts, clients, export, couple) per plan |

## Entitlement Grant Sources

- `own_subscription`: user's own active Stripe subscription
- `lifetime`: one-time lifetime purchase (Stripe checkout payment mode)
- `planner`: planner seat (D-02: 20 client limit)
- `couple_grant`: Couple Mode invitee grant (D-08: Couple Mode is paid feature)

## Couple Grants After the Change

- Separate grant row, removed on unlink (never touches purchased sources)
- If inviter loses Pro: invitee's couple_grant is revoked (resolves R-10 limitation)
- Grant has `expires_at` tied to inviter's subscription period

## Migration Plan (Expand → Contract)

1. **Expand:** Create new tables, backfill from R-05 report + Stripe data
2. **Dual-write:** Webhook writes to both new tables and `users.subscription_status` cache
3. **Switch reads:** `check_debt_limit()`, UI, digest, export read from `entitlements` view
4. **Contract:** Deprecate `users.subscription_status` as write target

Rollback at each step.

## Every Consumer of `users.subscription_status` (from V-06)

To be enumerated during R-34 implementation (V-06 verification). Known consumers:
- `check_debt_limit()` trigger
- Dashboard Pro gating
- Digest audience filter (R-30)
- Export Pro gating (R-26)
- Webhook status writes (R-06/R-07)

---

**Status:** APPROVED (AP-26, 2026-12-18). Design record only — no code or migration. R-34 complete.