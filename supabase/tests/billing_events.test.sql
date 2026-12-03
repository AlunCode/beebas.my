-- R-11 (H10 / AP-08): billing_events schema, PK idempotency, RLS default
-- deny, and the 90-day purge function. Handler-level idempotency (cases 1–7)
-- is vitest-covered in lib/billing/__tests__/process-event.test.ts; this
-- file covers the DB contract (incl. plan test case 8).
-- Docker start → run → stop per docs/testing/db-tests.md RAM rule.

begin;

select plan(18);

select tests.clear_auth();

-- Purge test needs an authenticated actor.
select tests.create_user('r11-purge@example.com') as uid \gset

-- Seed: one row older than the AP-08 90-day retention, two fresh rows
-- (superuser = service-role path).
insert into public.billing_events
  (stripe_event_id, type, livemode, object_id, received_at, status)
values
  ('evt_old',   'checkout.session.completed', false, 'cs_old', now() - interval '91 days', 'processed'),
  ('evt_fresh1', 'customer.subscription.updated', false, 'sub_1', now(), 'processed'),
  ('evt_fresh2', 'customer.subscription.deleted', false, 'sub_2', now(), 'received');

-- ── Schema ───────────────────────────────────────────────────────────────
select ok(
  to_regclass('public.billing_events') is not null,
  'T1: billing_events table exists'
);

select is(
  (select array_agg(column_name::text order by column_name)
     from information_schema.columns
    where table_schema = 'public' and table_name = 'billing_events'),
  array['email_sent','error','livemode','object_id','processed_at',
        'received_at','status','stripe_event_id','type']::text[],
  'T2: exact column set (no PII/card/debt columns — Blueprint §11.3)'
);

select is(
  (select a.attname
     from pg_index i
     join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any (i.indkey)
    where i.indrelid = 'public.billing_events'::regclass and i.indisprimary),
  'stripe_event_id',
  'T3: primary key is stripe_event_id (idempotency foundation)'
);

select throws_ok(
  $$ insert into public.billing_events (stripe_event_id, type, livemode)
     values ('evt_old', 'checkout.session.completed', false) $$,
  '23505',
  null,
  'T4: duplicate event ID rejected by PK (concurrent delivery loses cleanly)'
);

select throws_ok(
  $$ insert into public.billing_events (stripe_event_id, type, livemode, status)
     values ('evt_bad', 'foo.bar', false, 'bogus') $$,
  '23514',
  null,
  'T5: status outside the CHECK list rejected'
);

select is(
  (select column_default
     from information_schema.columns
    where table_schema = 'public' and table_name = 'billing_events'
      and column_name = 'email_sent'),
  'false',
  'T6: email_sent defaults to false'
);

select is(
  (select is_nullable
     from information_schema.columns
    where table_schema = 'public' and table_name = 'billing_events'
      and column_name = 'received_at'),
  'NO',
  'T7: received_at is NOT NULL (retention depends on it)'
);

select ok(
  exists (
    select 1 from pg_indexes
     where schemaname = 'public' and tablename = 'billing_events'
       and indexname = 'idx_billing_events_received_at'
  ),
  'T18: received_at index exists (purge performance)'
);

-- ── RLS: default deny (plan test case 8) ─────────────────────────────────
select ok(
  (select relrowsecurity from pg_class where oid = 'public.billing_events'::regclass),
  'T8: RLS enabled on billing_events'
);

select is(
  (select count(*) from pg_policies
    where schemaname = 'public' and tablename = 'billing_events'),
  0::bigint,
  'T9: zero policies — service_role only by design'
);

-- service_role (webhook path) sees the seeded rows.
set local role service_role;
select count(*) as svc_count from public.billing_events \gset
select tests.clear_auth();
select is(:'svc_count'::bigint, 3::bigint, 'T10: service_role SELECT sees all 3 rows');

-- authenticated sees nothing.
select tests.authenticate_as(:'uid');
select is(
  (select count(*) from public.billing_events),
  0::bigint,
  'T11: authenticated SELECT sees 0 rows'
);
select tests.clear_auth();

-- anon sees nothing and cannot insert.
select tests.authenticate_as_anon();
select is(
  (select count(*) from public.billing_events),
  0::bigint,
  'T12: anon SELECT sees 0 rows'
);
select throws_ok(
  $$ insert into public.billing_events (stripe_event_id, type, livemode)
     values ('evt_anon', 'foo.bar', false) $$,
  '42501',
  null,
  'T13: anon INSERT denied (RLS default deny)'
);
select tests.clear_auth();

-- ── Retention (AP-08: 90 days) ───────────────────────────────────────────
select public.purge_billing_events() as purged \gset
select is(:'purged'::bigint, 1::bigint, 'T14: purge deletes exactly the row past 90 days');

select is(
  (select count(*) from public.billing_events where stripe_event_id = 'evt_old'),
  0::bigint,
  'T15: expired row gone'
);

select is(
  (select count(*) from public.billing_events where stripe_event_id like 'evt_fresh%'),
  2::bigint,
  'T16: fresh rows retained'
);

select tests.authenticate_as(:'uid');
select throws_ok(
  'select public.purge_billing_events()',
  '42501',
  null,
  'T17: authenticated cannot execute purge (service_role only)'
);
select tests.clear_auth();

select * from finish();

rollback;