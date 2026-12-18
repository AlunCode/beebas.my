-- R-13 (H7 / AP-10): planner RLS per-command policies with WITH CHECK.
-- Plan §11 R-13 cases 1–10 + payments/milestones parity asserts (A11–A13).
-- V-09 (owner 2026-12-04): 0 rows with client_id in prod — seeds below are
-- superuser inserts exercising the NEW policies only.
-- Docker start → run → stop per docs/testing/db-tests.md RAM rule.

begin;

select plan(25);

select tests.clear_auth();

-- ── Actors ───────────────────────────────────────────────────────────────
select tests.create_user('r13-p1@example.com') as p1 \gset
select tests.create_user('r13-p2@example.com') as p2 \gset
select tests.create_user('r13-u@example.com')  as u  \gset

-- Individual user is pro so UPDATE/DELETE own debts are allowed (R-39 blocks free/cancelled edits).
update public.users set subscription_status = 'pro' where id = :'u';

select gen_random_uuid() as c1 \gset
select gen_random_uuid() as c2 \gset
select gen_random_uuid() as d1 \gset
select gen_random_uuid() as d2 \gset
select gen_random_uuid() as d3 \gset

insert into public.clients (id, planner_id, name, email) values
  (:'c1', :'p1', 'Client One', 'c1@example.com'),
  (:'c2', :'p2', 'Client Two', 'c2@example.com');

-- Seeded as superuser (bypasses RLS) — mirrors the V-09 schema semantics:
-- user_id = row owner (planner for client debts), client_id = association.
insert into public.debts
  (id, user_id, name, balance, interest_rate, minimum_payment, client_id) values
  (:'d1', :'p1', 'D1 planner row', 100, 1, 10, :'c1'),
  (:'d2', :'p2', 'D2 planner row', 100, 1, 10, :'c2'),
  (:'d3', :'u',  'D3 individual row', 100, 1, 10, null);

-- ── T1: P1 inserts own client debt → OK (plan case 1) ────────────────────
select tests.authenticate_as(:'p1');
select lives_ok(
  format(
    'insert into public.debts (user_id, name, balance, interest_rate, minimum_payment, client_id)'
    || ' values (%L, %L, 100, 1, 10, %L)',
    :'p1', 'T1 new', :'c1'),
  'T1: planner inserts own client debt (user_id = self) → allowed'
);
select tests.clear_auth();

-- ── T2: H7a — P1 inserts with user_id = U → denied (plan case 2) ─────────
select tests.authenticate_as(:'p1');
select throws_ok(
  format(
    'insert into public.debts (user_id, name, balance, interest_rate, minimum_payment, client_id)'
    || ' values (%L, %L, 100, 1, 10, %L)',
    :'u', 'T2 exploit', :'c1'),
  '42501',
  null,
  'T2 (H7a): planner cannot insert a row owned by another user'
);

-- ── T3: P1 inserts on P2''s client → denied (plan case 3) ────────────────
select throws_ok(
  format(
    'insert into public.debts (user_id, name, balance, interest_rate, minimum_payment, client_id)'
    || ' values (%L, %L, 100, 1, 10, %L)',
    :'p1', 'T3 cross-client', :'c2'),
  '42501',
  null,
  'T3: planner cannot insert on another planner''s client'
);
select tests.clear_auth();

-- ── T4 + T5: individual cannot attach client_id (H7b; plan cases 4–5) ────
select tests.authenticate_as(:'u');
select throws_ok(
  format('update public.debts set client_id = %L where id = %L', :'c1', :'d3'),
  '42501',
  null,
  'T4 (H7b): individual UPDATE attaching own debt to a planner client → denied'
);
select throws_ok(
  format(
    'insert into public.debts (user_id, name, balance, interest_rate, minimum_payment, client_id)'
    || ' values (%L, %L, 100, 1, 10, %L)',
    :'u', 'T5 inject', :'c1'),
  '42501',
  null,
  'T5: individual INSERT with a planner client_id → denied'
);
select tests.clear_auth();

-- ── T6: visibility scoping (plan case 6) ─────────────────────────────────
select tests.authenticate_as(:'p1');
select is(
  (select count(*) from public.debts where id = :'d1'::uuid),
  1::bigint,
  'T6a: planner sees own client row'
);
select is(
  (select count(*) from public.debts where id = :'d2'::uuid),
  0::bigint,
  'T6b: P1 does not see P2''s row by guessed UUID'
);
select tests.clear_auth();

select tests.authenticate_as(:'p2');
select is(
  (select count(*) from public.debts where id = :'d1'::uuid),
  0::bigint,
  'T6c: P2 does not see P1''s row'
);
select tests.clear_auth();

-- ── T7: P1 cannot change a row''s owner (plan case 7) ────────────────────
select tests.authenticate_as(:'p1');
select throws_ok(
  format('update public.debts set user_id = %L where id = %L', :'u', :'d1'),
  '42501',
  null,
  'T7: planner UPDATE changing user_id to another user → denied'
);

-- ── T8: guessed-UUID attacks on P2''s row (plan case 8) ──────────────────
-- P1 still authenticated from T7.
select lives_ok(
  format('update public.debts set name = %L where id = %L', 'hacked', :'d2'),
  'T8a: P1 UPDATE of P2 row by guessed UUID → 0 rows, no error'
);
select lives_ok(
  format('delete from public.debts where id = %L', :'d2'),
  'T8b: P1 DELETE of P2 row by guessed UUID → 0 rows, no error'
);
select tests.clear_auth();

select tests.authenticate_as(:'u');
select is(
  (select count(*) from public.debts where id = :'d2'::uuid),
  0::bigint,
  'T8c: individual SELECT of P2 row by guessed UUID → 0 rows'
);
select lives_ok(
  format('update public.debts set name = %L where id = %L', 'hacked2', :'d2'),
  'T8d: individual UPDATE of P2 row → 0 rows, no error'
);
select lives_ok(
  format('delete from public.debts where id = %L', :'d2'),
  'T8e: individual DELETE of P2 row → 0 rows, no error'
);
select tests.clear_auth();

select ok(
  exists (
    select 1 from public.debts
     where id = :'d2'::uuid and name = 'D2 planner row'
  ),
  'T8f: P2 row untouched after all guessed-UUID attempts'
);

-- ── T9: anon has no access to planner tables (plan case 9) ───────────────
select tests.authenticate_as_anon();
select is(
  (select count(*) from public.debts),
  0::bigint,
  'T9a: anon SELECT debts → 0 rows'
);
select throws_ok(
  $$ insert into public.debts (user_id, name, balance, interest_rate, minimum_payment)
     values (gen_random_uuid(), 'Anon', 100, 1, 10) $$,
  '42501',
  null,
  'T9b: anon INSERT denied'
);
select is(
  (select count(*) from public.clients),
  0::bigint,
  'T9c: anon SELECT clients → 0 rows'
);
select tests.clear_auth();

-- ── T10: regression — individual CRUD on own debts still works (case 10) ─
select tests.authenticate_as(:'u');
select lives_ok(
  format(
    'insert into public.debts (user_id, name, balance, interest_rate, minimum_payment)'
    || ' values (%L, %L, 100, 1, 10)',
    :'u', 'T10 new'),
  'T10a: individual INSERT own debt (client_id null) → allowed'
);
select is(
  (select count(*) from public.debts where user_id = :'u'::uuid),
  2::bigint,
  'T10b: individual owns exactly 2 debts (seed + T10a)'
);
select lives_ok(
  format(
    'update public.debts set name = %L where user_id = %L and name = %L',
    'T10 edited', :'u', 'T10 new'),
  'T10c: individual UPDATE own debt → allowed'
);
select lives_ok(
  format(
    'delete from public.debts where user_id = %L and name = %L',
    :'u', 'T10 edited'),
  'T10d: individual DELETE own debt → allowed'
);
select tests.clear_auth();

-- ── A11: payments — same client_id guard on individuals ──────────────────
select tests.authenticate_as(:'u');
select throws_ok(
  format(
    'insert into public.payments (debt_id, user_id, amount, payment_date, client_id)'
    || ' values (%L, %L, 50, now(), %L)',
    :'d3', :'u', :'c1'),
  '42501',
  null,
  'A11: individual cannot attach a payment to a planner client'
);
select tests.clear_auth();

-- ── A13 + A12: payments/milestones planner paths ─────────────────────────
select tests.authenticate_as(:'p1');
select lives_ok(
  format(
    'insert into public.payments (debt_id, user_id, amount, payment_date, client_id)'
    || ' values (%L, %L, 50, now(), %L)',
    :'d1', :'p1', :'c1'),
  'A13: planner INSERT payment on own client row → allowed'
);
select throws_ok(
  format(
    'insert into public.milestones (user_id, type, client_id)'
    || ' values (%L, %L, %L)',
    :'u', 'streak_3_months', :'c1'),
  '42501',
  null,
  'A12: planner cannot create a milestone owned by another user'
);
select tests.clear_auth();

select * from finish();

rollback;