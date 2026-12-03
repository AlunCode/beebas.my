# Database / RLS tests (pgTAP)

**Work item:** R-04 · **Runner:** Supabase CLI `supabase test db`

## Prerequisites

- A Docker-compatible daemon running. On this machine that is **Podman**:
  ```powershell
  podman machine start
  $env:DOCKER_HOST='npipe:////./pipe/docker_engine'
  ```
  (Docker Desktop also works if installed; set `DOCKER_HOST` only if the CLI cannot find the daemon.)
- Supabase CLI (`npx supabase` — also a devDependency, `npm run test:db`)
- Node 24 (same as CI)

### RAM hygiene (owner rule) — start late, stop early

Docker/Podman eats RAM and lags the owner's PC. Lifecycle:

1. **Start only when about to execute** the test (after test files are written):
   ```powershell
   podman machine start
   $env:DOCKER_HOST='npipe:////./pipe/docker_engine'
   ```
2. Run `supabase start` (first time / after stop) + `npm run test:db`.
3. **Stop immediately after**, success or failure:
   ```powershell
   npx supabase stop
   podman machine stop
   ```

Do not leave the stack running between work items. Data survives `supabase stop` (kept in a Docker volume).

## Layout

| Path | Purpose |
|---|---|
| `supabase/config.jsonc` | Local stack config (created by `supabase init`) |
| `supabase/migrations/` | Ordered, append-only schema migrations |
| `supabase/tests/00_helpers.test.sql` | Shared helpers: `tests.create_user`, `tests.authenticate_as`, `tests.authenticate_as_anon`, `tests.clear_auth`, `tests.insert_debt` |
| `supabase/tests/smoke_rls.test.sql` | R-04 cross-user smoke (8 assertions) |

## How helpers work

- `tests.create_user(email)` inserts into `auth.users`; the `on_auth_user_created` trigger seeds `public.users`.
- `tests.authenticate_as(uuid)` sets `request.jwt.claims` (`sub` + `role=authenticated`) and `SET LOCAL ROLE authenticated` for the **rest of the transaction**. `auth.uid()` then returns that uuid.
- `tests.clear_auth()` resets the role and clears claims — **call between actors**.
- Tests run inside an explicit transaction that is rolled back (`begin` … `rollback`) so the database is unchanged after a run.

## Running

```bash
# One-time: start local stack (applies all migrations)
npx -y supabase@3.5.0 start

# Run every supabase/tests/*.test.sql
npx -y supabase@3.5.0 test db

# Or via npm script (after deps installed)
npm run test:db
```

Stop the stack when done: `npx -y supabase@3.5.0 stop`.

## Conventions for new test files (R-09, R-10, R-11, R-13, R-14, R-15, R-16, R-19)

1. Name: `supabase/tests/<topic>.test.sql`.
2. Wrap in `begin;` … `rollback;`.
3. Use `select plan(N);` … `select * from finish();`.
4. Reuse helpers from `00_helpers.test.sql` — do not re-seed users ad hoc.
5. Always test **both** positive (owner allowed) and negative (other user / anon denied) paths, including guessed-UUID access.
6. New tables: enable RLS in the **same migration** as the table; add a matrix file in the same PR (plan §8.2).

## CI status

The GitHub Actions gate (R-03) currently runs typecheck / lint / vitest / build only — it does **not** start Docker/Supabase. Adding a `supabase test db` job is a documented follow-up (plan R-04: do not block on CI Docker). Until then, run DB tests locally before merging any migration or RLS change.

## Troubleshooting

- **`infinite recursion detected in policy`** — a policy subqueries the same table it guards; use a `SECURITY DEFINER` helper (see `20260814_fix_users_read_partner_policy.sql`).
- **`role "authenticated" does not exist`** — stack not started; run `supabase start` first.
- **Tests hang on `create_user`** — `auth.users` insert requires the local auth schema; ensure migrations ran (`supabase db reset`).
