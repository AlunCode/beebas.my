-- R-19: RLS matrix — public.payments (partner SELECT since R-16).
-- Docker start → run → stop per docs/testing/db-tests.md RAM rule.

begin;

select plan(17);

select tests.clear_auth();

select tests.create_user('rlsp-owner@example.com')   as owner_id   \gset
select tests.create_user('rlsp-other@example.com')   as other_id   \gset
select tests.create_user('rlsp-partner@example.com') as partner_id \gset
select tests.create_user('rlsp-planner@example.com') as planner_id \gset

update public.users set partner_id = :'partner_id' where id = :'owner_id';
update public.users set partner_id = :'owner_id' where id = :'partner_id';

-- Seeds: owner debt (payment FK) + owner payment (superuser).
insert into public.debts (id, user_id, name, balance, interest_rate, minimum_payment)
  values (gen_random_uuid(), :'owner_id', 'P matrix debt', 500, 5, 25);
select id as debt_id from public.debts where user_id = :'owner_id' \gset
insert into public.payments (id, debt_id, user_id, amount, payment_date)
  values (gen_random_uuid(), :'debt_id', :'owner_id', 50, now());
select id as payment_id from public.payments where user_id = :'owner_id' \gset

-- ── Owner: own-row CRUD ──────────────────────────────────────────────────
select tests.authenticate_as(:'owner_id');
select is(
  (select count(*) from public.payments where id = :'payment_id'::uuid),
  1::bigint,
  'P1: owner SELECTs own payment'
);
select lives_ok(
  format(
    'insert into public.payments (debt_id, user_id, amount, payment_date)'
    || ' values (%L, %L, 25, now())', :'debt_id', :'owner_id'),
  'P2: owner INSERTs own payment'
);
select lives_ok(
  format('update public.payments set amount = 60 where id = %L', :'payment_id'),
  'P3: owner UPDATEs own payment'
);
select lives_ok(
  format('delete from public.payments where user_id = %L and amount = 25', :'owner_id'),
  'P4: owner DELETEs own payment'
);
select tests.clear_auth();

-- ── Other authenticated user (exact/guessed UUID) ────────────────────────
select tests.authenticate_as(:'other_id');
select is(
  (select count(*) from public.payments where id = :'payment_id'::uuid),
  0::bigint,
  'P5: other user SELECT of owner payment → 0 rows'
);
select lives_ok(
  format('update public.payments set amount = 1 where id = %L', :'payment_id'),
  'P6: other user UPDATE → 0 rows'
);
select lives_ok(
  format('delete from public.payments where id = %L', :'payment_id'),
  'P7: other user DELETE → 0 rows'
);
select throws_ok(
  format(
    'insert into public.payments (debt_id, user_id, amount, payment_date)'
    || ' values (%L, %L, 1, now())', :'debt_id', :'owner_id'),
  '42501',
  null,
  'P8: other user INSERT with someone else''s user_id → denied'
);
select tests.clear_auth();

select is(
  (select amount from public.payments where id = :'payment_id'::uuid),
  60::numeric,
  'P9: payment intact (amount 60) after foreign attempts'
);

-- ── Linked partner: SELECT yes (R-16), writes no ─────────────────────────
select tests.authenticate_as(:'partner_id');
select is(
  (select count(*) from public.payments where id = :'payment_id'::uuid),
  1::bigint,
  'P10: linked partner SELECTs the owner''s payment (R-16)'
);
select throws_ok(
  format(
    'insert into public.payments (debt_id, user_id, amount, payment_date)'
    || ' values (%L, %L, 1, now())', :'debt_id', :'owner_id'),
  '42501',
  null,
  'P11: partner INSERT with owner''s user_id → denied'
);
select lives_ok(
  format('update public.payments set amount = 2 where id = %L', :'payment_id'),
  'P12: partner UPDATE → 0 rows'
);

-- ── Ex-partner: immediate loss after unlink (same session) ───────────────
select public.unlink_couple();
select is(
  (select count(*) from public.payments where id = :'payment_id'::uuid),
  0::bigint,
  'P13: ex-partner SELECT → 0 rows immediately after unlink'
);
select tests.clear_auth();

-- ── Planner (non-client data) ────────────────────────────────────────────
select tests.authenticate_as(:'planner_id');
select is(
  (select count(*) from public.payments where id = :'payment_id'::uuid),
  0::bigint,
  'P14: planner SELECT of non-client payment → 0 rows'
);
select throws_ok(
  format(
    'insert into public.payments (debt_id, user_id, amount, payment_date)'
    || ' values (%L, %L, 1, now())', :'debt_id', :'owner_id'),
  '42501',
  null,
  'P15: planner INSERT with someone else''s user_id → denied'
);

-- ── Anon ─────────────────────────────────────────────────────────────────
select tests.authenticate_as_anon();
select is(
  (select count(*) from public.payments),
  0::bigint,
  'P16: anon SELECT payments → 0 rows'
);
select throws_ok(
  $$ insert into public.payments (debt_id, user_id, amount, payment_date)
     values (gen_random_uuid(), gen_random_uuid(), 1, now()) $$,
  '42501',
  null,
  'P17: anon INSERT denied'
);
select tests.clear_auth();

select * from finish();

rollback;