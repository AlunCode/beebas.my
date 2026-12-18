-- R-19: RLS matrix — public.debts (the flagship table).
-- Matrix (plan §11 R-19): Owner ✓ | Other (exact/guessed UUID) 0/denied |
-- Linked partner SELECT ✓ (D-14), writes denied | Ex-partner 0 immediately
-- after unlink (same session) | Planner (non-client) 0/denied | Anon denied.
-- Also: INSERT with someone else's user_id, UPDATE changing user_id.
-- Docker start → run → stop per docs/testing/db-tests.md RAM rule.

begin;

select plan(21);

select tests.clear_auth();

select tests.create_user('rlsd-owner@example.com')   as owner_id   \gset
select tests.create_user('rlsd-other@example.com')   as other_id   \gset
select tests.create_user('rlsd-partner@example.com') as partner_id \gset
select tests.create_user('rlsd-planner@example.com') as planner_id \gset

-- Owner is pro so UPDATE/DELETE own debts are allowed (R-39 blocks free/cancelled edits).
update public.users set subscription_status = 'pro' where id = :'owner_id';

update public.users set partner_id = :'partner_id' where id = :'owner_id';
update public.users set partner_id = :'owner_id' where id = :'partner_id';

-- Victim row every actor will aim at (superuser seed; owner = free user ✓).
insert into public.debts (id, user_id, name, balance, interest_rate, minimum_payment)
  values (gen_random_uuid(), :'owner_id', 'Matrix victim', 1000, 10, 50);
select id as victim_id from public.debts where user_id = :'owner_id' \gset

-- ── Owner: own-row CRUD ──────────────────────────────────────────────────
select tests.authenticate_as(:'owner_id');
select is(
  (select count(*) from public.debts where id = :'victim_id'::uuid),
  1::bigint,
  'D1: owner SELECTs own debt'
);
select lives_ok(
  format(
    'insert into public.debts (user_id, name, balance, interest_rate, minimum_payment)'
    || ' values (%L, %L, 100, 1, 10)', :'owner_id', 'Owner new'),
  'D2: owner INSERTs own debt'
);
select lives_ok(
  format('update public.debts set name = %L where id = %L', 'Owner edited', :'victim_id'),
  'D3: owner UPDATEs own debt'
);
select lives_ok(
  format(
    'delete from public.debts where user_id = %L and name = %L',
    :'owner_id', 'Owner new'),
  'D4: owner DELETEs own debt'
);
-- Plan case: UPDATE changing user_id → denied (R-13 WITH CHECK).
select throws_ok(
  format('update public.debts set user_id = %L where id = %L', :'other_id', :'victim_id'),
  '42501',
  null,
  'D5: owner UPDATE changing user_id → denied'
);
select tests.clear_auth();

-- ── Other authenticated user (exact UUID / guessed id) ───────────────────
select tests.authenticate_as(:'other_id');
select is(
  (select count(*) from public.debts where id = :'victim_id'::uuid),
  0::bigint,
  'D6: other user SELECT of victim debt (guessed UUID) → 0 rows'
);
select lives_ok(
  format('update public.debts set name = %L where id = %L', 'hacked', :'victim_id'),
  'D7: other user UPDATE of victim debt → 0 rows'
);
select lives_ok(
  format('delete from public.debts where id = %L', :'victim_id'),
  'D8: other user DELETE of victim debt → 0 rows'
);
select throws_ok(
  format(
    'insert into public.debts (user_id, name, balance, interest_rate, minimum_payment)'
    || ' values (%L, %L, 100, 1, 10)', :'owner_id', 'Injected'),
  '42501',
  null,
  'D9: other user INSERT with someone else''s user_id → denied'
);
select tests.clear_auth();

-- Victim survived D5–D9 untouched?
select ok(
  exists (
    select 1 from public.debts
     where id = :'victim_id'::uuid and name = 'Owner edited' and user_id = :'owner_id'::uuid
  ),
  'D10: victim debt intact (owner edit stuck, owner unchanged) after all foreign attempts'
);

-- ── Linked partner: SELECT yes, writes no (D-14) ─────────────────────────
select tests.authenticate_as(:'partner_id');
select is(
  (select count(*) from public.debts where id = :'victim_id'::uuid),
  1::bigint,
  'D11: linked partner SELECTs the owner''s debt (D-14)'
);
select throws_ok(
  format(
    'insert into public.debts (user_id, name, balance, interest_rate, minimum_payment)'
    || ' values (%L, %L, 100, 1, 10)', :'owner_id', 'Partner inject'),
  '42501',
  null,
  'D12: partner INSERT with owner''s user_id → denied'
);
select lives_ok(
  format('update public.debts set name = %L where id = %L', 'partner-edit', :'victim_id'),
  'D13: partner UPDATE of owner debt → 0 rows'
);
select lives_ok(
  format('delete from public.debts where id = %L', :'victim_id'),
  'D14: partner DELETE of owner debt → 0 rows'
);

-- ── Ex-partner: access ends immediately after unlink (same session) ──────
select public.unlink_couple();
select is(
  (select count(*) from public.debts where id = :'victim_id'::uuid),
  0::bigint,
  'D15: ex-partner SELECT → 0 rows immediately after unlink (same session)'
);
select tests.clear_auth();

-- ── Planner (non-client data) ────────────────────────────────────────────
select tests.authenticate_as(:'planner_id');
select is(
  (select count(*) from public.debts where id = :'victim_id'::uuid),
  0::bigint,
  'D16: planner SELECT of non-client debt → 0 rows'
);
select throws_ok(
  format(
    'insert into public.debts (user_id, name, balance, interest_rate, minimum_payment)'
    || ' values (%L, %L, 100, 1, 10)', :'owner_id', 'Planner inject'),
  '42501',
  null,
  'D17: planner INSERT with someone else''s user_id → denied'
);
select lives_ok(
  format('update public.debts set name = %L where id = %L', 'planner-edit', :'victim_id'),
  'D18: planner UPDATE of non-client debt → 0 rows'
);

-- ── Anon ─────────────────────────────────────────────────────────────────
select tests.authenticate_as_anon();
select is(
  (select count(*) from public.debts),
  0::bigint,
  'D19: anon SELECT debts → 0 rows'
);
select throws_ok(
  $$ insert into public.debts (user_id, name, balance, interest_rate, minimum_payment)
     values (gen_random_uuid(), 'Anon', 100, 1, 10) $$,
  '42501',
  null,
  'D20: anon INSERT denied'
);
select lives_ok(
  format('delete from public.debts where id = %L', :'victim_id'),
  'D21: anon DELETE → 0 rows'
);
select tests.clear_auth();

select * from finish();

rollback;