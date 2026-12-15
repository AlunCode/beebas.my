# Release checklist (R-37)

Run before promoting a build to production. Every box = explicit yes.

## 1. Gates (all must be green on `main`)

- [ ] `npm run typecheck` · `npm run lint` · `npx vitest run`
- [ ] `npm run build` · `node scripts/check-entitlement-writes.mjs`
- [ ] `npm run check:claims` (banned marketing claims)
- [ ] `npm run check:bundle` (no secrets in `.next/static`) — also runs in CI
- [ ] DB changes? `npm run test:db` (full pgTAP incl. RLS matrix) locally — CI has no Docker
- [ ] CI run for the commit is green (typecheck · lint · vitest · guards · build)

## 2. Migrations & data

- [ ] New migrations: append-only, locally tested, listed in the PR
- [ ] **Production migration apply has explicit owner approval (AP-28)**
- [ ] Backup freshness: daily backup exists for today (Supabase → Backups) before schema changes

## 3. Environment & secrets

- [ ] Env diff reviewed — new/changed keys set in Vercel **preview AND production**
      (see `environments.md` for the separation matrix)
- [ ] No secret committed (`.env*` untouched; `check:bundle` green)

## 4. Monitoring & recovery

- [ ] Sentry DSN present for the target environment (`SENTRY_DSN` /
      `NEXT_PUBLIC_SENTRY_DSN`) and `environment` tag = `VERCEL_ENV`
- [ ] Rollback known: previous Vercel deployment ready to promote
      (`backup-restore.md` §3)

## 5. Product / legal spot-checks

- [ ] Smoke: signup → add debt → payoff plan renders
- [ ] Billing path (if touched): webhook responds, `checkout/success` transitions
- [ ] Legal pages + disclaimers still accurate (`/privacy`, `/terms`)
- [ ] Mobile viewport OK for UI changes
- [ ] OAuth check recorded below (owner action, once)

## 6. Owner actions (recorded, one-off)

- [ ] **Google OAuth:** provider enabled + OAuth consent screen status
      confirmed in Google Console. The client's Authorized redirect URI must be
      the **Supabase callback** `https://qwhcqfwsjzsamrtyudlq.supabase.co/auth/v1/callback`
      (fixed per project — never changes per environment; no Google Console
      change needed when switching domains). Supabase Auth redirect URLs must
      include the production origin's `/auth/confirm` — per auth config
      (`social-buttons.tsx` redirectTo), **not** `/auth/callback`. Currently
      `https://beebas-my.vercel.app/auth/confirm` is listed; add
      `https://beebas.my/auth/confirm` when the domain switches.
      — **status: redirect URIs verified 2026-12-15 (Google Console client +
      Supabase allow-list screenshots); Google sign-in confirmed working —
      linked Google accounts exist (adminbeebas, munirbahrin). Remaining:
      consent-screen Publishing status (Testing vs Published) one-glance check
      (R-37)**
- [ ] Vercel environment separation confirmed (see `environments.md`) —
      **verified NOT separated 2026-12-15 (Stripe CLI evidence): preview AND
      production both run `sk_test`** (owner-confirmed). Live mode
      (`acct_1TOrs8PnGCmaK6e4`) has **0 webhook endpoints** and all three
      `STRIPE_PRO_*_PRICE_ID` prices **do not exist in live mode**. Before
      public launch: recreate products/prices in live mode, reveal live keys,
      create the live webhook endpoint + `whsec`, and update the Vercel
      Production env group (`environments.md` matrix) — PENDING

## Rollback quick-reference

Vercel → Deployments → previous good → **Promote** (seconds). Env changes:
paste back the recorded previous value → redeploy. Schema: forward-fix
migration, or full restore per `backup-restore.md` §2.