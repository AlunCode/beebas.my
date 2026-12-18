-- R-09 (H4 / AP-06): debt-limit trigger must block INSERT for every
-- non-paid status (free AND cancelled etc.), paid allow-list may exceed 3,
-- advisory-lock race guard present, per-user counting, UPDATE/DELETE of
-- existing rows unaffected (D-03 edit guard is R-39).
-- Docker start → run → stop per docs/testing/db-tests.md RAM rule.

begin;

select plan(13);

select tests.clear_auth();

-- ── Users ─────────────────────────────────────────────────────────────────
select tests.create_user('dl-free@example.com')  as free_id  \gset
select tests.create_user('dl-c3@example.com')    as c3_id    \gset
select tests.create_user('dl-c5@example.com')    as c5_id    \gset
select tests.create_user('dl-pro@example.com')   as pro_id   \gset
select tests.create_user('dl-life@example.com')  as life_id  \gset
select tests.create_user('dl-plan@example.com')  as plan_id  \gset
select tests.create_user('dl-inv@example.com')   as inv_id   \gset
select tests.create_user('dl-other@example.com') as other_id \gset

-- Statuses (superuser; webhook normally owns these writes)
update public.users set subscription_status = 'cancelled'
  where id = :'c3_id';
update public.users set subscription_status = 'pro'
  where id = :'pro_id';
update public.users set subscription_status = 'pro_lifetime'
  where id = :'life_id';
update public.users set subscription_status = 'planner_monthly'
  where id = :'plan_id';
update public.users set subscription_status = 'pro', couple_invitee = true
  where id = :'inv_id';

-- Seed: free user → exactly 3 (counts 0,1,2 < 3 → allowed)
select tests.insert_debt(:'free_id', 'F1', 100, 1, 10);
select tests.insert_debt(:'free_id', 'F2', 100, 1, 10);
select tests.insert_debt(:'free_id', 'F3', 100, 1, 10);

-- Seed: cancelled user → exactly 3 (0,1,2 < 3 allowed even when cancelled)
select tests.insert_debt(:'c3_id', 'C1', 100, 1, 10);
select tests.insert_debt(:'c3_id', 'C2', 100, 1, 10);
select tests.insert_debt(:'c3_id', 'C3', 100, 1, 10);

-- Seed: cancelled user with 5 → must seed while pro (4th/5th blocked otherwise)
update public.users set subscription_status = 'pro' where id = :'c5_id';
select tests.insert_debt(:'c5_id', 'K1', 100, 1, 10);
select tests.insert_debt(:'c5_id', 'K2', 100, 1, 10);
select tests.insert_debt(:'c5_id', 'K3', 100, 1, 10);
select tests.insert_debt(:'c5_id', 'K4', 100, 1, 10);
select tests.insert_debt(:'c5_id', 'K5', 100, 1, 10);
update public.users set subscription_status = 'cancelled' where id = :'c5_id';

-- Seed: paid users → 3 each (4th asserted below)
select tests.insert_debt(:'pro_id',  'P1', 100, 1, 10);
select tests.insert_debt(:'pro_id',  'P2', 100, 1, 10);
select tests.insert_debt(:'pro_id',  'P3', 100, 1, 10);
select tests.insert_debt(:'life_id', 'L1', 100, 1, 10);
select tests.insert_debt(:'life_id', 'L2', 100, 1, 10);
select tests.insert_debt(:'life_id', 'L3', 100, 1, 10);
select tests.insert_debt(:'plan_id', 'M1', 100, 1, 10);
select tests.insert_debt(:'plan_id', 'M2', 100, 1, 10);
select tests.insert_debt(:'plan_id', 'M3', 100, 1, 10);
select tests.insert_debt(:'inv_id',  'I1', 100, 1, 10);
select tests.insert_debt(:'inv_id',  'I2', 100, 1, 10);
select tests.insert_debt(:'inv_id',  'I3', 100, 1, 10);

-- Seed: second free user → exactly 3 (while free_id already has 3)
select tests.insert_debt(:'other_id', 'O1', 100, 1, 10);
select tests.insert_debt(:'other_id', 'O2', 100, 1, 10);
select tests.insert_debt(:'other_id', 'O3', 100, 1, 10);

-- ── A1: free user, 3 debts → 4th INSERT raises (as authenticated) ─────────
select tests.authenticate_as(:'free_id');
select throws_ok(
  format(
    'insert into public.debts (user_id, name, balance, interest_rate, minimum_payment)'
    || ' values (%L, %L, 100, 1, 10)',
    :'free_id', 'F4'),
  'P0001',
  'Free plan allows a maximum of 3 debts. Upgrade to Pro for unlimited debts.',
  'A1: free user 4th INSERT raises'
);

-- ── A2: cancelled user, 3 debts → 4th INSERT raises (the H4 fix) ──────────
select tests.authenticate_as(:'c3_id');
select throws_ok(
  format(
    'insert into public.debts (user_id, name, balance, interest_rate, minimum_payment)'
    || ' values (%L, %L, 100, 1, 10)',
    :'c3_id', 'C4'),
  'P0001',
  'Free plan allows a maximum of 3 debts. Upgrade to Pro for unlimited debts.',
  'A2: cancelled user 4th INSERT raises'
);

-- ── A3a: cancelled user, 5 existing → INSERT raises ───────────────────────
select tests.authenticate_as(:'c5_id');
select throws_ok(
  format(
    'insert into public.debts (user_id, name, balance, interest_rate, minimum_payment)'
    || ' values (%L, %L, 100, 1, 10)',
    :'c5_id', 'K6'),
  'P0001',
  'Free plan allows a maximum of 3 debts. Upgrade to Pro for unlimited debts.',
  'A3a: cancelled user with 5 debts INSERT raises'
);

-- ── A3b: UPDATE of existing debt now DENIED for cancelled (R-39 D-03 guard) ─
select throws_ok(
  format(
    'update public.debts set name = %L where user_id = %L and name = %L',
    'K1-edited', :'c5_id', 'K1'),
  '42501',
  null,
  'A3b: cancelled user UPDATE of existing debt → denied (R-39 D-03 block)'
);

-- ── A3c: DELETE of existing debt still succeeds ───────────────────────────
select lives_ok(
  format(
    'delete from public.debts where user_id = %L and name = %L',
    :'c5_id', 'K1'),
  'A3c: cancelled user DELETE of existing debt succeeds'
);

-- ── A4: pro / pro_lifetime / planner may INSERT beyond 3 ──────────────────
select tests.clear_auth();
select lives_ok(
  format(
    'insert into public.debts (user_id, name, balance, interest_rate, minimum_payment)'
    || ' values (%L, %L, 100, 1, 10)',
    :'pro_id', 'P4'),
  'A4a: pro user INSERT beyond 3 succeeds'
);
select lives_ok(
  format(
    'insert into public.debts (user_id, name, balance, interest_rate, minimum_payment)'
    || ' values (%L, %L, 100, 1, 10)',
    :'life_id', 'L4'),
  'A4b: pro_lifetime user INSERT beyond 3 succeeds'
);
select lives_ok(
  format(
    'insert into public.debts (user_id, name, balance, interest_rate, minimum_payment)'
    || ' values (%L, %L, 100, 1, 10)',
    :'plan_id', 'M4'),
  'A4c: planner_monthly user INSERT beyond 3 succeeds'
);

-- ── A5: couple invitee granted pro may INSERT beyond 3 ────────────────────
select lives_ok(
  format(
    'insert into public.debts (user_id, name, balance, interest_rate, minimum_payment)'
    || ' values (%L, %L, 100, 1, 10)',
    :'inv_id', 'I4'),
  'A5: couple invitee (granted pro) INSERT beyond 3 succeeds'
);

-- ── A6: advisory-lock race guard present in function body ─────────────────
-- (structural proxy: a true two-session race needs parallel connections,
--  out of scope for single-session pgTAP — lock makes it impossible.)
select ok(
  exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'check_debt_limit'
      and pg_get_functiondef(p.oid) like '%pg_advisory_xact_lock%'
  ),
  'A6: check_debt_limit takes pg_advisory_xact_lock (concurrent-insert race guard)'
);

-- ── A7a: per-user counting — second free user reaches 3 despite first ─────
select is(
  (select count(*) from public.debts where user_id = :'other_id'),
  3::bigint,
  'A7a: second free user reaches 3 while first already has 3 (per-user count)'
);

-- ── A7b: second free user 4th INSERT raises ───────────────────────────────
select tests.authenticate_as(:'other_id');
select throws_ok(
  format(
    'insert into public.debts (user_id, name, balance, interest_rate, minimum_payment)'
    || ' values (%L, %L, 100, 1, 10)',
    :'other_id', 'O4'),
  'P0001',
  'Free plan allows a maximum of 3 debts. Upgrade to Pro for unlimited debts.',
  'A7b: second free user 4th INSERT raises'
);
select tests.clear_auth();

-- ── A8: superuser/service-role (RLS bypassed) INSERT at limit still raises ─
select throws_ok(
  format(
    'insert into public.debts (user_id, name, balance, interest_rate, minimum_payment)'
    || ' values (%L, %L, 100, 1, 10)',
    :'free_id', 'F5-svc'),
  'P0001',
  'Free plan allows a maximum of 3 debts. Upgrade to Pro for unlimited debts.',
  'A8: superuser/service-role INSERT at limit still raises (trigger ignores RLS)'
);

select * from finish();

rollback;
