-- R-39 (D-03): enforce edit-after-cancellation block.
-- D-03 decided 2026-12-18: cancelled users can view/delete/export but NOT UPDATE.
-- Docker start → run → stop per docs/testing/db-tests.md RAM rule.

begin;

select plan(9);

select tests.clear_auth();

-- ── Users ─────────────────────────────────────────────────────────────────
select tests.create_user('deb-edit-free@example.com')   as free_id   \gset
select tests.create_user('deb-edit-cancelled@example.com') as cancelled_id \gset
select tests.create_user('deb-edit-pro@example.com')   as pro_id    \gset
select tests.create_user('deb-edit-other@example.com') as other_id  \gset

-- Set paid statuses (default is free).
update public.users set subscription_status = 'pro' where id = :'pro_id';

-- Seed debts while pro, then flip to cancelled (so cancelled user HAS debts).
update public.users set subscription_status = 'pro' where id = :'cancelled_id';
select tests.insert_debt(:'cancelled_id', 'C1', 1000, 10, 50);
select tests.insert_debt(:'cancelled_id', 'C2', 2000, 5, 100);
update public.users set subscription_status = 'cancelled' where id = :'cancelled_id';

-- Free user with 3 debts (at limit).
select tests.insert_debt(:'free_id', 'F1', 1000, 10, 50);
select tests.insert_debt(:'free_id', 'F2', 2000, 5, 100);
select tests.insert_debt(:'free_id', 'F3', 3000, 8, 150);

-- Pro user with 1 debt.
select tests.insert_debt(:'pro_id', 'P1', 5000, 12, 200);

-- Other user's debt (for cross-user UPDATE test).
select tests.insert_debt(:'other_id', 'O1', 1000, 10, 50);

-- ── T1: cancelled user UPDATE own debt → denied ───────────────────────────
select tests.authenticate_as(:'cancelled_id');
select throws_ok(
  format(
    'update public.debts set balance = 500 where user_id = %L and name = %L',
    :'cancelled_id', 'C1'),
  '42501',
  null,
  'T1: cancelled user UPDATE own debt → denied (D-03 block)'
);
select tests.clear_auth();

-- ── T2: cancelled user DELETE own debt → allowed ──────────────────────────
select tests.authenticate_as(:'cancelled_id');
select lives_ok(
  format('delete from public.debts where user_id = %L and name = %L', :'cancelled_id', 'C2'),
  'T2: cancelled user DELETE own debt → allowed'
);
select tests.clear_auth();

-- ── T3: cancelled user SELECT own debt → allowed (export path) ────────────
select tests.authenticate_as(:'cancelled_id');
select is(
  (select count(*) from public.debts where user_id = :'cancelled_id'),
  1::bigint,
  'T3: cancelled user SELECT own debt → 1 row remains (export allowed)'
);
select tests.clear_auth();

-- ── T4: free user UPDATE own debt → denied ────────────────────────────────
select tests.authenticate_as(:'free_id');
select throws_ok(
  format(
    'update public.debts set balance = 500 where user_id = %L and name = %L',
    :'free_id', 'F1'),
  '42501',
  null,
  'T4: free user UPDATE own debt → denied (D-03 block)'
);
select tests.clear_auth();

-- ── T5: pro user UPDATE own debt → allowed ────────────────────────────────
select tests.authenticate_as(:'pro_id');
select lives_ok(
  format('update public.debts set balance = 4000 where user_id = %L and name = %L', :'pro_id', 'P1'),
  'T5: pro user UPDATE own debt → allowed'
);
select tests.clear_auth();

-- ── T6: cross-user UPDATE → denied (RLS filters to 0 rows) ────────────────
select tests.authenticate_as(:'other_id');
select lives_ok(
  format(
    'update public.debts set balance = 1 where user_id = %L and name = %L',
    :'free_id', 'F1'),
  'T6: other user UPDATE someone else''s debt → 0 rows (RLS denied)'
);
select tests.clear_auth();
select is(
  (select count(*) from public.debts where user_id = :'free_id' and name = 'F1'),
  1::bigint,
  'T6b: free user debt F1 unchanged after cross-user UPDATE attempt'
);
select tests.clear_auth();

-- ── T7: cancelled→pro user UPDATE own debt → allowed after re-subscribe ──
update public.users set subscription_status = 'pro' where id = :'cancelled_id';
select tests.authenticate_as(:'cancelled_id');
select lives_ok(
  format('update public.debts set balance = 750 where user_id = %L and name = %L', :'cancelled_id', 'C1'),
  'T7: cancelled→pro user UPDATE own debt → allowed after re-subscribe'
);
select tests.clear_auth();

-- ── T8: trigger function exists ───────────────────────────────────────────
select ok(
  exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'check_debt_edit_allowed'
  ),
  'T8: check_debt_edit_allowed trigger function exists'
);

select * from finish();

rollback;
