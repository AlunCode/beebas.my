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

- [ ] **Google OAuth:** provider enabled in Google Console + redirect URLs
      include production origin (`https://beebas.my/auth/callback` per auth
      config) — **status: PENDING owner confirmation (R-37)**
- [ ] Vercel environment separation confirmed (see `environments.md`) — PENDING

## Rollback quick-reference

Vercel → Deployments → previous good → **Promote** (seconds). Env changes:
paste back the recorded previous value → redeploy. Schema: forward-fix
migration, or full restore per `backup-restore.md` §2.