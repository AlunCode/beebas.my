-- R-19: RLS matrix — public.milestones (partner SELECT since R-16).
-- Docker start → run → stop per docs/testing/db-tests.md RAM rule.

begin;

select plan(15);

select tests.clear_auth();

select tests.create_user('rlsm-owner@example.com')   as owner_id   \gset
select tests.create_user('rlsm-other@example.com')   as other_id   \gset
select tests.create_user('rlsm-partner@example.com') as partner_id \gset
select tests.create_user('rlsm-planner@example.com') as planner_id \gset

update public.users set partner_id = :'partner_id' where id = :'owner_id';
update public.users set partner_id = :'owner_id' where id = :'partner_id';

-- Seed: owner milestone (superuser; debt_id is nullable).
insert into public.milestones (id, user_id, type)
  values (gen_random_uuid(), :'owner_id', 'streak_3_months');
select id as milestone_id from public.milestones where user_id = :'owner_id' \gset

-- ── Owner: own-row CRUD ──────────────────────────────────────────────────
select tests.authenticate_as(:'owner_id');
select is(
  (select count(*) from public.milestones where id = :'milestone_id'::uuid),
  1::bigint,
  'M1: owner SELECTs own milestone'
);
select lives_ok(
  format(
    'insert into public.milestones (user_id, type) values (%L, %L)',
    :'owner_id', 'streak_6_months'),
  'M2: owner INSERTs own milestone'
);
select lives_ok(
  format(
    'update public.milestones set type = %L where id = %L',
    'streak_12_months', :'milestone_id'),
  'M3: owner UPDATEs own milestone'
);
select lives_ok(
  format(
    'delete from public.milestones where user_id = %L and type = %L',
    :'owner_id', 'streak_6_months'),
  'M4: owner DELETEs own milestone'
);
select tests.clear_auth();

-- ── Other authenticated user (exact/guessed UUID) ────────────────────────
select tests.authenticate_as(:'other_id');
select is(
  (select count(*) from public.milestones where id = :'milestone_id'::uuid),
  0::bigint,
  'M5: other user SELECT of owner milestone → 0 rows'
);
select lives_ok(
  format(
    'update public.milestones set type = %L where id = %L',
    'all_debts_paid', :'milestone_id'),
  'M6: other user UPDATE → 0 rows'
);
select lives_ok(
  format('delete from public.milestones where id = %L', :'milestone_id'),
  'M7: other user DELETE → 0 rows'
);
select throws_ok(
  format(
    'insert into public.milestones (user_id, type) values (%L, %L)',
    :'owner_id', 'first_debt_paid'),
  '42501',
  null,
  'M8: other user INSERT with someone else''s user_id → denied'
);
select tests.clear_auth();

select is(
  (select type::text from public.milestones where id = :'milestone_id'::uuid),
  'streak_12_months',
  'M9: milestone intact after foreign attempts'
);

-- ── Linked partner: SELECT yes (R-16), writes no ─────────────────────────
select tests.authenticate_as(:'partner_id');
select is(
  (select count(*) from public.milestones where id = :'milestone_id'::uuid),
  1::bigint,
  'M10: linked partner SELECTs the owner''s milestone (R-16)'
);
select throws_ok(
  format(
    'insert into public.milestones (user_id, type) values (%L, %L)',
    :'owner_id', 'first_debt_paid'),
  '42501',
  null,
  'M11: partner INSERT with owner''s user_id → denied'
);

-- ── Ex-partner: immediate loss after unlink (same session) ───────────────
select public.unlink_couple();
select is(
  (select count(*) from public.milestones where id = :'milestone_id'::uuid),
  0::bigint,
  'M12: ex-partner SELECT → 0 rows immediately after unlink'
);
select tests.clear_auth();

-- ── Planner (non-client data) ────────────────────────────────────────────
select tests.authenticate_as(:'planner_id');
select is(
  (select count(*) from public.milestones where id = :'milestone_id'::uuid),
  0::bigint,
  'M13: planner SELECT of non-client milestone → 0 rows'
);

-- ── Anon ─────────────────────────────────────────────────────────────────
select tests.authenticate_as_anon();
select is(
  (select count(*) from public.milestones),
  0::bigint,
  'M14: anon SELECT milestones → 0 rows'
);
select throws_ok(
  $$ insert into public.milestones (user_id, type)
     values (gen_random_uuid(), 'streak_3_months') $$,
  '42501',
  null,
  'M15: anon INSERT denied'
);
select tests.clear_auth();

select * from finish();

rollback;