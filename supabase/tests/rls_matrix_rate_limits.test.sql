-- R-19: RLS matrix — public.rate_limits (service-role only; no user_id,
-- every human actor is "0 rows / denied"). Depth lives in rate_limits.test.sql.
-- Docker start → run → stop per docs/testing/db-tests.md RAM rule.

begin;

select plan(8);

select tests.clear_auth();

select tests.create_user('rlsr-other@example.com')  as other_id  \gset
select tests.create_user('rlsr-planner@example.com') as planner_id \gset

-- Seed one row (superuser = service-role path).
insert into public.rate_limits (key, window_started_at, count, expires_at)
  values ('rls-matrix-seed', now(), 1, now() + interval '1 hour');

-- ── Authenticated user (no ownership concept on this table) ──────────────
select tests.authenticate_as(:'other_id');
select is(
  (select count(*) from public.rate_limits),
  0::bigint,
  'R1: authenticated SELECT → 0 rows'
);
select throws_ok(
  $$ insert into public.rate_limits (key, expires_at)
     values ('injected-key', now() + interval '1 hour') $$,
  '42501',
  null,
  'R2: authenticated INSERT → denied (RLS default deny)'
);
select lives_ok(
  $$ update public.rate_limits set count = 999 where key = 'rls-matrix-seed' $$,
  'R3: authenticated UPDATE → 0 rows'
);
select lives_ok(
  $$ delete from public.rate_limits where key = 'rls-matrix-seed' $$,
  'R4: authenticated DELETE → 0 rows'
);
select tests.clear_auth();

-- ── Planner (non-client data) ────────────────────────────────────────────
select tests.authenticate_as(:'planner_id');
select is(
  (select count(*) from public.rate_limits),
  0::bigint,
  'R5: planner SELECT → 0 rows'
);
select tests.clear_auth();

-- ── Anon ─────────────────────────────────────────────────────────────────
select tests.authenticate_as_anon();
select is(
  (select count(*) from public.rate_limits),
  0::bigint,
  'R6: anon SELECT → 0 rows'
);
select throws_ok(
  $$ insert into public.rate_limits (key, expires_at)
     values ('anon-key', now() + interval '1 hour') $$,
  '42501',
  null,
  'R7: anon INSERT denied'
);
select tests.clear_auth();

select is(
  (select count(*) from public.rate_limits where key = 'rls-matrix-seed'),
  1::bigint,
  'R8: seed row intact'
);

select * from finish();

rollback;