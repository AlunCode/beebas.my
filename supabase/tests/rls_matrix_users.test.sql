-- R-19: RLS matrix — public.users.
-- Matrix (plan §11 R-19): Owner ✓ | Other (exact UUID) 0/denied |
-- Linked partner 0 (direct read; id+email via get_partner_profile only —
-- R-14) | Ex-partner 0 | Planner 0 | Anon denied.
-- Docker start → run → stop per docs/testing/db-tests.md RAM rule.

begin;

select plan(13);

select tests.clear_auth();

select tests.create_user('rlsu-owner@example.com')   as owner_id   \gset
select tests.create_user('rlsu-other@example.com')   as other_id   \gset
select tests.create_user('rlsu-partner@example.com') as partner_id \gset
select tests.create_user('rlsu-planner@example.com') as planner_id \gset

-- Link owner ↔ partner (superuser).
update public.users set partner_id = :'partner_id' where id = :'owner_id';
update public.users set partner_id = :'owner_id' where id = :'partner_id';

-- ── Owner: full own-row CRUD ─────────────────────────────────────────────
select tests.authenticate_as(:'owner_id');
select is(
  (select count(*) from public.users where id = :'owner_id'::uuid),
  1::bigint,
  'U1: owner SELECTs own row'
);
select lives_ok(
  format('update public.users set digest_opted_out = false where id = %L', :'owner_id'),
  'U2: owner UPDATEs own row'
);
select tests.clear_auth();

-- ── Other authenticated user (exact UUID / guessed id) ───────────────────
select tests.authenticate_as(:'other_id');
select is(
  (select count(*) from public.users where id = :'owner_id'::uuid),
  0::bigint,
  'U3: other user SELECT of owner row (exact UUID) → 0 rows'
);
select lives_ok(
  format('update public.users set digest_opted_out = true where id = %L', :'owner_id'),
  'U4: other user UPDATE of owner row → 0 rows'
);
select throws_ok(
  format('insert into public.users (id, email) values (%L, %L)', :'owner_id', 'dupe@rls.test'),
  '42501',
  null,
  'U5: other user INSERT with someone else''s id → denied (WITH CHECK id = auth.uid())'
);
select lives_ok(
  format('delete from public.users where id = %L', :'owner_id'),
  'U6: other user DELETE of owner row → 0 rows'
);
select tests.clear_auth();

-- Owner untouched by U4/U6?
select is(
  (select digest_opted_out from public.users where id = :'owner_id'::uuid),
  false,
  'U7: owner row unchanged after other-user UPDATE/DELETE attempts'
);

-- ── Linked partner: direct users read is closed (R-14) ──────────────────
select tests.authenticate_as(:'partner_id');
select is(
  (select count(*) from public.users where id = :'owner_id'::uuid),
  0::bigint,
  'U8: linked partner direct SELECT of partner row → 0 rows (R-14)'
);
select lives_ok(
  format('update public.users set digest_opted_out = true where id = %L', :'owner_id'),
  'U9: linked partner UPDATE of partner row → 0 rows'
);

-- ── Ex-partner: access must end immediately after unlink (same session) ──
select public.unlink_couple();
select is(
  (select count(*) from public.users where id = :'owner_id'::uuid),
  0::bigint,
  'U10: after unlink (same session) ex-partner SELECT → 0 rows'
);
select tests.clear_auth();

-- ── Planner (non-client data) ────────────────────────────────────────────
select tests.authenticate_as(:'planner_id');
select is(
  (select count(*) from public.users where id = :'owner_id'::uuid),
  0::bigint,
  'U11: planner SELECT of a non-client user row → 0 rows'
);
select tests.clear_auth();

-- ── Anon ─────────────────────────────────────────────────────────────────
select tests.authenticate_as_anon();
select is(
  (select count(*) from public.users),
  0::bigint,
  'U12: anon SELECT users → 0 rows'
);
select throws_ok(
  $$ insert into public.users (id, email) values (gen_random_uuid(), 'anon@rls.test') $$,
  '42501',
  null,
  'U13: anon INSERT denied'
);
select tests.clear_auth();

select * from finish();

rollback;