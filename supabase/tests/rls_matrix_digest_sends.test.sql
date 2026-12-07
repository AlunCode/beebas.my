-- R-30 (AP-22): digest_sends — schema + default-deny RLS matrix. The cron
-- writes with the service role (bypasses RLS); clients may not read or
-- write their send ledger at all.
begin;
create extension if not exists pgtap;

select plan(16);

select tests.create_user('a@example.com') as a_id \gset
select tests.create_user('b@example.com') as b_id \gset
select tests.create_user('partner@example.com') as p_id \gset

-- Couple a ↔ partner (superuser seeding)
update public.users set partner_id = :'p_id' where id = :'a_id';
update public.users set partner_id = :'a_id' where id = :'p_id';

-- Superuser seeds the rows used by the SELECT/UNIQUE/cascade cases
insert into public.digest_sends (user_id, period, status, attempts, sent_at)
values (:'a_id', '2026-12', 'sent', 1, now());

-- T1: table exists
select has_table('public', 'digest_sends', 'R-30: digest_sends table exists');

-- T2: unique (user, period) — never record a period twice
select throws_ok(
  format($$ insert into public.digest_sends (user_id, period, status, attempts)
           values (%L, '2026-12', 'sent', 1) $$, :'a_id'),
  '23505', null,
  'R-30: UNIQUE (user_id, period) blocks duplicate period rows'
);

-- T3: period format YYYY-MM enforced
select throws_ok(
  format($$ insert into public.digest_sends (user_id, period)
           values (%L, 'dec-2026') $$, :'a_id'),
  '23514', null,
  'R-30: period must be YYYY-MM'
);

-- T4: status allow-list enforced
select throws_ok(
  format($$ insert into public.digest_sends (user_id, period, status)
           values (%L, '2027-01', 'sending') $$, :'a_id'),
  '23514', null,
  'R-30: status must be sent|failed|skipped'
);

-- T5: RLS enabled
select ok(
  (select relrowsecurity from pg_class where oid = 'public.digest_sends'::regclass),
  'R-30: RLS enabled on digest_sends'
);

-- T6–T9: OWNER — default deny (no client policies)
select tests.authenticate_as(:'a_id');
select is(
  (select count(*)::integer from public.digest_sends),
  0, 'M: owner SELECT → 0 rows (service-role table)');
select throws_ok(
  format($$ insert into public.digest_sends (user_id, period) values (%L, '2027-02') $$, auth.uid()),
  '42501', null,
  'M: owner INSERT denied');
-- Data-modifying CTEs must be at the top level (PostgreSQL requirement)
with u as (update public.digest_sends set status = 'failed' returning 1)
select is((select count(*)::integer from u), 0, 'M: owner UPDATE affects 0 rows');
with d as (delete from public.digest_sends returning 1)
select is((select count(*)::integer from d), 0, 'M: owner DELETE affects 0 rows');

-- T10–T11: other authenticated user
select tests.authenticate_as(:'b_id');
select is(
  (select count(*)::integer from public.digest_sends),
  0, 'M: other SELECT → 0 rows');
select throws_ok(
  format($$ insert into public.digest_sends (user_id, period) values (%L, '2027-03') $$,
         :'a_id'),
  '42501', null,
  'M: other INSERT denied');

-- T12–T13: linked partner — same default deny (ledger is not couple-shared)
select tests.authenticate_as(:'p_id');
select is(
  (select count(*)::integer from public.digest_sends where user_id = :'a_id'),
  0, 'M: partner SELECT → 0 rows');
select throws_ok(
  format($$ insert into public.digest_sends (user_id, period) values (%L, '2027-04') $$,
         :'a_id'),
  '42501', null,
  'M: partner INSERT denied');

-- T14–T15: anon
select tests.authenticate_as_anon();
select is(
  (select count(*)::integer from public.digest_sends),
  0, 'M: anon SELECT → 0 rows');
select throws_ok(
  format($$ insert into public.digest_sends (user_id, period) values (%L, '2027-05') $$,
         :'a_id'),
  '42501', null,
  'M: anon INSERT denied');

-- T16: ledger rows cascade with the user (deletion removes history rows)
select tests.clear_auth();
insert into public.digest_sends (user_id, period, status, attempts)
values (:'p_id', '2026-11', 'sent', 1);
delete from auth.users where id = :'p_id';
select is(
  (select count(*)::integer from public.digest_sends where user_id = :'p_id'),
  0, 'R-30: deleting the user cascades their ledger rows');

select * from finish();
rollback;