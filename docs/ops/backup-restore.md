# Backup & restore runbook (R-36)

**Approval:** AP-25 (DECIDED 2026-12-05) — **Supabase Free tier**: automatic
daily backups only, **NO PITR**. Recorded recovery objectives:

| Objective | Value (owner-accepted 2026-12-05) |
|---|---|
| **RPO** (max data loss) | **≤ 24 hours** — bounded by the daily backup |
| **RTO** (target recovery time) | **≤ 4 hours** following this runbook |

> Upgrade lever (owner decision later): PITR requires the Supabase **Pro**
> plan — revisit if a 24-hour loss window becomes unacceptable.

## 1. What is backed up, where

- **Supabase Free daily backup** — full project (auth + database + storage),
  managed by Supabase (dashboard → Project Settings → Database → Backups).
- **Schema source of truth** — `supabase/migrations/` in this repo (GitHub).
- **App** — Vercel deployments (each deploy restorable from history).
- **Secrets** — NOT backed up anywhere; they are re-creatable by rotation
  (see `incident-response.md`) — treat the rotation procedures as part of DR.

## 2. Restore procedure — always into a SEPARATE project

Never restore over the live project. Restore → verify → cut over via env.

1. **Create the target** — new Supabase project (same region).
2. **Fetch the backup** — dashboard → Backups → download the daily dump;
   equivalent CLI: `pg_dump` of the source (see drill for the exact
   command shape).
3. **Load it** — `psql "<new project URL>?sslmode=require" -f backup.sql`
   (the dump contains schema + data, including `auth`).
4. **Configure the target** — Auth URL configuration, providers, SMTP;
   regenerate/review API keys.
5. **Cut over** — update Vercel env (`NEXT_PUBLIC_SUPABASE_URL`,
   `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) →
   redeploy. Record previous values first (rollback = restore them).
6. **Restart services / verify** — when restoring into a *live* project,
   restart the auth service afterwards (drill #1 hit GoTrue's
   `cached plan must not change result type` until restarted); a brand-new
   project is inherently fresh. Then run the drill checklist: row counts
   match the backup, RLS still enabled on every user-data table, a real
   login works, webhook and checkout smoke-tested against Stripe test mode
   where possible.
   *Role note:* `auth` schema is owned by `supabase_auth_admin` — run
   destroy/restore SQL as the superuser `supabase_admin`.

## 3. Migration & deployment rollback

- **App deploy:** Vercel → Project → Deployments → previous good deploy →
  *Promote to Production* (seconds; do this first for code incidents).
- **Env vars:** never edit blind — copy the previous value into the change
  note, save, redeploy; rollback = paste back + redeploy.
- **Migrations are append-only** (AGENTS.md): a bad migration is fixed by a
  **new forward-fix migration**, never by editing an applied file. If the
  damage cannot be forward-fixed (rare), fall back to §2 restore into a
  separate project and cut over.

## 4. Restore drill log (plan R-36 test case)

| # | Date | Scope | Duration | Verified | Result |
|---|---|---|---|---|---|
| 1 | 2026-12-08 | **Local** stack (Podman + `supabase start`) — `pg_dump -n public -n auth -n tests` (as `supabase_admin`) → drop `public`/`auth`/`tests` + realtime publications → `psql -v ON_ERROR_STOP=1` restore → re-verify | **41 s** | counts `1,1,0,0` identical pre/post; RLS enabled on all **10** user-data tables; real password login via GoTrue **OK after auth restart** | **PASS** |

### Drill #1 detail (2026-12-08, local stack)

- **Baseline (T0 07:24:03 MYT):** signup + password login OK;
  counts `auth.users, users, debts, digest_sends` = `1,1,0,0`.
- **Steps:** `pg_dump -U supabase_admin -n public -n auth -n tests`
  (144,446 bytes) → `drop schema public/auth/tests cascade` + drop the two
  realtime publications (superuser — `auth` is owned by
  `supabase_auth_admin`) → restore with `psql -v ON_ERROR_STOP=1`
  (exit 0, no errors).
- **Verified (T1 07:24:44, duration 41 s):** counts identical `1,1,0,0`;
  RLS enabled on all 10 user-data tables (billing_events, clients,
  couple_invites, debts, digest_sends, milestones, payments, rate_limits,
  sharing_audit_events, users); real password login **500 → OK after
  restarting the auth service**.
- **Finding (baked into §2 step 6):** first login failed with
  `cached plan must not change result type (SQLSTATE 0A000)` — stale
  GoTrue prepared statements after a same-project schema restore; restart
  auth (or use a fresh project, which is what §2 prescribes) then verify.

**Production drill:** still owned by the owner (Free-tier dashboard restore
→ separate project per §2). Target: once before launch.