-- R-04 smoke: cross-user RLS on public.debts.
-- Run: supabase test db   (requires Docker + `supabase start`)
--
-- Pattern: attack as Bob/anon, then verify DB state as superuser
-- (tests.clear_auth) — otherwise Bob's own SELECT RLS would hide
-- successful attacks and give false passes.

begin;

select plan(9);

-- ── Seed ──────────────────────────────────────────────────────────────
select tests.clear_auth();
select tests.create_user('alice@example.com') as alice_id
\gset
select tests.create_user('bob@example.com') as bob_id
\gset

-- Seed Alice's debt as superuser (insert_debt is SECURITY DEFINER)
select tests.insert_debt(:'alice_id', 'Alice CC', 5000, 18, 150) as alice_debt_id
\gset

-- ── A1: Alice can see her own debt ────────────────────────────────────
select tests.clear_auth();
select tests.authenticate_as(:'alice_id');
select ok(
  exists(
    select 1 from public.debts
    where id = :'alice_debt_id'::uuid and user_id = :'alice_id'::uuid
  ),
  'A1: Alice can see her own debt'
);

-- ── A2: Bob cannot SELECT Alice debt by exact UUID ────────────────────
select tests.clear_auth();
select tests.authenticate_as(:'bob_id');
select is(
  (select count(*) from public.debts where id = :'alice_debt_id'::uuid),
  0::bigint,
  'A2: Bob SELECT on Alice debt by exact UUID returns 0 rows'
);

-- ── A3: Bob UPDATE has no effect (verify as superuser) ────────────────
update public.debts
set balance = 1
where id = :'alice_debt_id'::uuid;
select tests.clear_auth();
select is(
  (select balance from public.debts where id = :'alice_debt_id'::uuid),
  5000::numeric,
  'A3: Bob UPDATE did not change Alice balance (still 5000)'
);

-- ── A4: Bob DELETE has no effect (verify as superuser) ────────────────
select tests.authenticate_as(:'bob_id');
delete from public.debts where id = :'alice_debt_id'::uuid;
select tests.clear_auth();
select ok(
  exists(select 1 from public.debts where id = :'alice_debt_id'::uuid),
  'A4: Bob DELETE did not remove Alice debt'
);

-- ── A5: Bob cannot INSERT a debt owned by Alice ───────────────────────
select tests.authenticate_as(:'bob_id');
select throws_ok(
  format(
    'insert into public.debts (user_id, name, balance, interest_rate, minimum_payment) values (%L, %L, 100, 1, 10)',
    :'alice_id', 'Injected'
  ),
  '42501',
  null,
  'A5: Bob cannot INSERT debt with Alice user_id'
);
select tests.clear_auth();
select is(
  (select count(*) from public.debts
   where user_id = :'alice_id'::uuid and name = 'Injected'),
  0::bigint,
  'A5b: no injected row exists after denied INSERT'
);

-- ── A6/A7: anon sees nothing and cannot insert ────────────────────────
select tests.authenticate_as_anon();
select is(
  (select count(*) from public.debts),
  0::bigint,
  'A6: anon SELECT sees 0 debts'
);
select throws_ok(
  $$ insert into public.debts (user_id, name, balance, interest_rate, minimum_payment)
     values (gen_random_uuid(), 'Anon', 1, 1, 1) $$,
  '42501',
  null,
  'A7: anon INSERT denied'
);

-- ── A8: Alice still owns exactly her debt after all attempts ──────────
select tests.clear_auth();
select tests.authenticate_as(:'alice_id');
select is(
  (select count(*) from public.debts where user_id = :'alice_id'::uuid),
  1::bigint,
  'A8: Alice still has exactly 1 debt (untouched by Bob/anon attempts)'
);

select * from finish();

rollback;
