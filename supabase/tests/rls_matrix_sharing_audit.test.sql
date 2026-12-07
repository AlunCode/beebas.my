-- R-19: RLS matrix — public.sharing_audit_events.
-- NOTE (deliberate deviation from the generic matrix): actor OR subject
-- keeps SELECT access AFTER unlink too — an audit row about a dissolved
-- partnership stays visible to both parties it concerns (plan R-16 T6
-- asserts the actor side; X1 below asserts the subject side).
-- Docker start → run → stop per docs/testing/db-tests.md RAM rule.

begin;

select plan(10);

select tests.clear_auth();

select tests.create_user('rlsa-actor@example.com')   as actor_id   \gset
select tests.create_user('rlsa-subject@example.com') as subject_id \gset
select tests.create_user('rlsa-other@example.com')   as other_id   \gset
select tests.create_user('rlsa-planner@example.com') as planner_id \gset

update public.users set partner_id = :'subject_id' where id = :'actor_id';
update public.users set partner_id = :'actor_id' where id = :'subject_id';

-- Seeds (superuser): one event the actor authored, one the subject is party to.
insert into public.sharing_audit_events (id, event_type, actor_id, subject_id)
  values (gen_random_uuid(), 'invite_created', :'actor_id', null),
         (gen_random_uuid(), 'invite_accepted', :'actor_id', :'subject_id');

-- ── Actor: SELECT own; no direct writes ──────────────────────────────────
select tests.authenticate_as(:'actor_id');
select is(
  (select count(*) from public.sharing_audit_events where actor_id = :'actor_id'::uuid),
  2::bigint,
  'A1: actor SELECTs their own events'
);
select throws_ok(
  format(
    'insert into public.sharing_audit_events (event_type, actor_id)'
    || ' values (%L, %L)', 'unlinked', :'actor_id'),
  '42501',
  null,
  'A2: direct INSERT denied (RPC-only writes)'
);
select lives_ok(
  format(
    'update public.sharing_audit_events set metadata = ''{}''::jsonb where actor_id = %L',
    :'actor_id'),
  'A3: direct UPDATE → 0 rows (no UPDATE policy)'
);
select lives_ok(
  format('delete from public.sharing_audit_events where actor_id = %L', :'actor_id'),
  'A4: direct DELETE → 0 rows (no DELETE policy)'
);
select tests.clear_auth();

-- ── Subject (linked partner) ─────────────────────────────────────────────
select tests.authenticate_as(:'subject_id');
select is(
  (select count(*) from public.sharing_audit_events
    where subject_id = :'subject_id'::uuid),
  1::bigint,
  'S1: subject SELECTs events they are party to'
);

-- ── Ex-partner: subject access SURVIVES unlink by design (see header) ────
select public.unlink_couple();
select is(
  (select count(*) from public.sharing_audit_events
    where subject_id = :'subject_id'::uuid),
  1::bigint,
  'X1: ex-partner still reads events they are subject of (deliberate)'
);
select tests.clear_auth();

-- ── Unrelated user ───────────────────────────────────────────────────────
select tests.authenticate_as(:'other_id');
select is(
  (select count(*) from public.sharing_audit_events),
  0::bigint,
  'O1: unrelated user SELECT → 0 rows'
);
select tests.clear_auth();

-- ── Planner (non-client data) ────────────────────────────────────────────
select tests.authenticate_as(:'planner_id');
select is(
  (select count(*) from public.sharing_audit_events),
  0::bigint,
  'PL1: planner SELECT → 0 rows'
);
select tests.clear_auth();

-- ── Anon ─────────────────────────────────────────────────────────────────
select tests.authenticate_as_anon();
select is(
  (select count(*) from public.sharing_audit_events),
  0::bigint,
  'AN1: anon SELECT → 0 rows'
);
select throws_ok(
  $$ insert into public.sharing_audit_events (event_type, actor_id)
     values ('unlinked', gen_random_uuid()) $$,
  '42501',
  null,
  'AN2: anon INSERT denied'
);
select tests.clear_auth();

select * from finish();

rollback;