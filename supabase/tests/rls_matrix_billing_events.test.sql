-- R-19: RLS matrix — public.billing_events (service-role only; the table
-- has no user_id, so every human actor is "other": 0 rows / denied).
-- Dedicated depth lives in billing_events.test.sql (schema, purge, RPC).
-- Docker start → run → stop per docs/testing/db-tests.md RAM rule.

begin;

select plan(8);

select tests.clear_auth();

select tests.create_user('rlsb-other@example.com')  as other_id  \gset
select tests.create_user('rlsb-planner@example.com') as planner_id \gset

-- Seed one row (superuser = service-role path) so 0-row asserts mean something.
insert into public.billing_events (stripe_event_id, type, livemode, object_id)
  values ('evt_rls_matrix_seed', 'checkout.session.completed', false, 'cs_seed');

-- ── Authenticated user (no ownership concept on this table) ──────────────
select tests.authenticate_as(:'other_id');
select is(
  (select count(*) from public.billing_events),
  0::bigint,
  'B1: authenticated SELECT → 0 rows'
);
select throws_ok(
  $$ insert into public.billing_events (stripe_event_id, type, livemode)
     values ('evt_injected', 'foo.bar', false) $$,
  '42501',
  null,
  'B2: authenticated INSERT → denied (RLS default deny)'
);
select lives_ok(
  $$ update public.billing_events set type = 'x' where stripe_event_id = 'evt_rls_matrix_seed' $$,
  'B3: authenticated UPDATE → 0 rows'
);
select lives_ok(
  $$ delete from public.billing_events where stripe_event_id = 'evt_rls_matrix_seed' $$,
  'B4: authenticated DELETE → 0 rows'
);
select tests.clear_auth();

-- ── Planner (non-client data) ────────────────────────────────────────────
select tests.authenticate_as(:'planner_id');
select is(
  (select count(*) from public.billing_events),
  0::bigint,
  'B5: planner SELECT → 0 rows'
);
select tests.clear_auth();

-- ── Anon ─────────────────────────────────────────────────────────────────
select tests.authenticate_as_anon();
select is(
  (select count(*) from public.billing_events),
  0::bigint,
  'B6: anon SELECT → 0 rows'
);
select throws_ok(
  $$ insert into public.billing_events (stripe_event_id, type, livemode)
     values ('evt_anon', 'foo.bar', false) $$,
  '42501',
  null,
  'B7: anon INSERT denied'
);
select tests.clear_auth();

-- Seed still intact after all foreign attempts?
select is(
  (select count(*) from public.billing_events where stripe_event_id = 'evt_rls_matrix_seed'),
  1::bigint,
  'B8: seed row intact'
);

select * from finish();

rollback;