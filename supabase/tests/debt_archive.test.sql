-- R-28 (AP-27): archived debts — additive column, the free-plan limit
-- counts ACTIVE rows only, RLS unchanged for archived rows, and the
-- user-initiated delete stays a real delete.
begin;
create extension if not exists pgtap;

select plan(13);

select tests.create_user('a@example.com') as a_id \gset
select tests.create_user('b@example.com') as b_id \gset
select tests.create_user('partner@example.com') as p_id \gset

-- Couple a ↔ partner (superuser seeding, mirrors the R-10 pattern)
update public.users set partner_id = :'p_id' where id = :'a_id';
update public.users set partner_id = :'a_id' where id = :'p_id';

-- T1: column exists
select has_column('public', 'debts', 'archived_at', 'R-28: archived_at column exists');

-- T2: nullable (additive — no backfill, no NOT NULL)
select is(
  (select is_nullable from information_schema.columns
    where table_schema = 'public' and table_name = 'debts' and column_name = 'archived_at'),
  'YES',
  'R-28: archived_at is nullable'
);

-- T3: migration is additive (fresh DB, zero archived rows)
select is(
  (select count(*)::integer from public.debts where archived_at is not null),
  0,
  'R-28: migration is additive (no existing row archived)'
);

-- Limit behaviour for the free user 'a': 2 active + 3 archived → 3rd active OK
select tests.authenticate_as(:'a_id');

select lives_ok(
  $$ insert into public.debts (user_id, name, balance, interest_rate, minimum_payment)
     values (auth.uid(), 'active 1', 100, 5, 10) $$,
  'R-28: free user may insert active debt 1'
);
select lives_ok(
  $$ insert into public.debts (user_id, name, balance, interest_rate, minimum_payment)
     values (auth.uid(), 'active 2', 100, 5, 10) $$,
  'R-28: free user may insert active debt 2'
);
select lives_ok(
  $$ insert into public.debts (user_id, name, balance, interest_rate, minimum_payment, archived_at)
     values (auth.uid(), 'old paid 1', 100, 5, 10, now()),
            (auth.uid(), 'old paid 2', 100, 5, 10, now()),
            (auth.uid(), 'old paid 3', 100, 5, 10, now()) $$,
  'R-28: archived rows do not consume the limit'
);

-- T7: 3rd ACTIVE allowed although6 rows exist (only2 active)
select lives_ok(
  $$ insert into public.debts (user_id, name, balance, interest_rate, minimum_payment)
     values (auth.uid(), 'active 3', 100, 5, 10) $$,
  'R-28: limit counts active rows only (3rd active allowed)'
);

-- T8: 4th ACTIVE blocked (3 active now, regardless of archived rows)
select throws_ok(
  $$ insert into public.debts (user_id, name, balance, interest_rate, minimum_payment)
     values (auth.uid(), 'active 4', 100, 5, 10) $$,
  'P0001',
  'Free plan allows a maximum of 3 debts. Upgrade to Pro for unlimited debts.',
  'R-28: free plan still caps at 3 ACTIVE debts'
);

-- T9: owner sees own archived rows (archived ≠ hidden)
select is(
  (select count(*)::integer from public.debts
    where user_id = :'a_id' and archived_at is not null),
  3,
  'R-28: owner SELECT sees own archived rows'
);

-- T10: an unrelated user sees none of them (RLS intact for archived rows)
select tests.authenticate_as(:'b_id');
select is(
  (select count(*)::integer from public.debts where user_id = :'a_id'),
  0,
  'R-28: other user sees no archived rows (RLS)'
);

-- T11: the linked partner sees shared history (D-14 — RLS allows; the
-- dashboard query filters archived_at itself, R-28 app layer)
select tests.authenticate_as(:'p_id');
select is(
  (select count(*)::integer from public.debts
    where user_id = :'a_id' and archived_at is not null),
  3,
  'R-28: partner RLS allows shared archived rows'
);

-- T12–T13: user-initiated deleteDebt stays a REAL delete (unchanged)
select tests.authenticate_as(:'a_id');
select lives_ok(
  $$ delete from public.debts
     where id = (select id from public.debts where user_id = auth.uid() and name = 'active 1') $$,
  'R-28: user-initiated delete of an active debt still removes the row'
);
select is(
  (select count(*)::integer from public.debts
    where user_id = :'a_id' and name = 'active 1'),
  0,
  'R-28: deleted row is gone (not archived)'
);

select * from finish();
rollback;