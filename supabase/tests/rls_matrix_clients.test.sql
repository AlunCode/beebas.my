-- R-19: RLS matrix — public.clients (planner-owned; no partner policy).
-- Docker start → run → stop per docs/testing/db-tests.md RAM rule.

begin;

select plan(14);

select tests.clear_auth();

select tests.create_user('rlsc-victim@example.com')  as victim_id  \gset
select tests.create_user('rlsc-other@example.com')   as other_id   \gset
select tests.create_user('rlsc-partner@example.com') as partner_id \gset
select tests.create_user('rlsc-otherp@example.com')  as otherp_id  \gset

update public.users set partner_id = :'partner_id' where id = :'victim_id';
update public.users set partner_id = :'victim_id' where id = :'partner_id';

-- Seed: two clients for the victim planner (superuser).
insert into public.clients (id, planner_id, name, email)
  values (gen_random_uuid(), :'victim_id', 'Client One', 'c1@rls.test'),
         (gen_random_uuid(), :'victim_id', 'Client Two', 'c2@rls.test');
select id as c1_id from public.clients where name = 'Client One' \gset

-- ── Owner (the planner): own-row CRUD ────────────────────────────────────
select tests.authenticate_as(:'victim_id');
select is(
  (select count(*) from public.clients where id = :'c1_id'::uuid),
  1::bigint,
  'C1: planner SELECTs own client'
);
select lives_ok(
  format(
    'insert into public.clients (planner_id, name, email) values (%L, %L, %L)',
    :'victim_id', 'Client Three', 'c3@rls.test'),
  'C2: planner INSERTs own client'
);
select lives_ok(
  format('update public.clients set name = %L where id = %L', 'Client One Edited', :'c1_id'),
  'C3: planner UPDATEs own client'
);
select lives_ok(
  format(
    'delete from public.clients where planner_id = %L and name = %L',
    :'victim_id', 'Client Three'),
  'C4: planner DELETEs own client'
);
-- Plan case: UPDATE changing the owner → denied (WITH CHECK planner_id).
select throws_ok(
  format('update public.clients set planner_id = %L where id = %L', :'other_id', :'c1_id'),
  '42501',
  null,
  'C5: planner UPDATE changing planner_id → denied'
);
select tests.clear_auth();

-- ── Other authenticated user ─────────────────────────────────────────────
select tests.authenticate_as(:'other_id');
select is(
  (select count(*) from public.clients where id = :'c1_id'::uuid),
  0::bigint,
  'C6: other user SELECT of victim client → 0 rows'
);
select throws_ok(
  format(
    'insert into public.clients (planner_id, name, email) values (%L, %L, %L)',
    :'victim_id', 'Injected', 'x@rls.test'),
  '42501',
  null,
  'C7: other user INSERT with someone else''s planner_id → denied'
);
select lives_ok(
  format('update public.clients set name = %L where id = %L', 'hacked', :'c1_id'),
  'C8: other user UPDATE → 0 rows'
);
select lives_ok(
  format('delete from public.clients where id = %L', :'c1_id'),
  'C9: other user DELETE → 0 rows'
);
select tests.clear_auth();

select is(
  (select name from public.clients where id = :'c1_id'::uuid),
  'Client One Edited',
  'C10: client intact after foreign attempts'
);

-- ── Linked partner / ex-partner: clients have no partner policy ──────────
select tests.authenticate_as(:'partner_id');
select is(
  (select count(*) from public.clients where id = :'c1_id'::uuid),
  0::bigint,
  'C11: linked partner SELECT of planner client → 0 rows'
);
select public.unlink_couple();
select is(
  (select count(*) from public.clients where id = :'c1_id'::uuid),
  0::bigint,
  'C12: ex-partner SELECT → 0 rows after unlink (same session)'
);
select tests.clear_auth();

-- ── Other planner (cross-planner isolation) ──────────────────────────────
select tests.authenticate_as(:'otherp_id');
select is(
  (select count(*) from public.clients where id = :'c1_id'::uuid),
  0::bigint,
  'C13: other planner SELECT of a rival planner client → 0 rows'
);
select tests.clear_auth();

-- ── Anon ─────────────────────────────────────────────────────────────────
select tests.authenticate_as_anon();
select is(
  (select count(*) from public.clients),
  0::bigint,
  'C14: anon SELECT clients → 0 rows'
);
select tests.clear_auth();

select * from finish();

rollback;