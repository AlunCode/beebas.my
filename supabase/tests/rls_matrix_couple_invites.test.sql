-- R-19: RLS matrix — public.couple_invites (inviter-SELECT only; writes
-- exclusively through the SECURITY DEFINER RPCs — see couple_invites.test).
-- Docker start → run → stop per docs/testing/db-tests.md RAM rule.

begin;

select plan(10);

select tests.clear_auth();

select tests.create_user('rlsi-inviter@example.com') as inviter_id \gset
select tests.create_user('rlsi-other@example.com')   as other_id   \gset
select tests.create_user('rlsi-partner@example.com') as partner_id \gset
select tests.create_user('rlsi-planner@example.com') as planner_id \gset

update public.users set partner_id = :'partner_id' where id = :'inviter_id';
update public.users set partner_id = :'inviter_id' where id = :'partner_id';

-- Seed: inviter's pending invite (through the RPC, as the inviter).
select tests.authenticate_as(:'inviter_id');
select public.create_couple_invite(:'inviter_id', '\x4101'::bytea);
select tests.clear_auth();
select id as invite_id from public.couple_invites where inviter_id = :'inviter_id' \gset

-- ── Owner (the inviter): SELECT own; no direct writes ────────────────────
select tests.authenticate_as(:'inviter_id');
select is(
  (select count(*) from public.couple_invites where id = :'invite_id'::uuid),
  1::bigint,
  'I1: inviter SELECTs own invite'
);
select throws_ok(
  format(
    'insert into public.couple_invites (inviter_id, token_hash, expires_at)'
    || ' values (%L, %L, now() + interval ''1 day'')',
    :'inviter_id', '\x9999'),
  '42501',
  null,
  'I2: direct INSERT denied (RPC-only writes)'
);
select lives_ok(
  format(
    'update public.couple_invites set expires_at = expires_at where id = %L',
    :'invite_id'),
  'I3: direct UPDATE → 0 rows (no UPDATE policy)'
);
select lives_ok(
  format('delete from public.couple_invites where id = %L', :'invite_id'),
  'I4: direct DELETE → 0 rows (no DELETE policy)'
);
select tests.clear_auth();

-- ── Other authenticated user ─────────────────────────────────────────────
select tests.authenticate_as(:'other_id');
select is(
  (select count(*) from public.couple_invites where id = :'invite_id'::uuid),
  0::bigint,
  'I5: other user SELECT of inviter invite → 0 rows'
);
select tests.clear_auth();

-- ── Planner (non-client data) ────────────────────────────────────────────
select tests.authenticate_as(:'planner_id');
select is(
  (select count(*) from public.couple_invites where id = :'invite_id'::uuid),
  0::bigint,
  'I6: planner SELECT → 0 rows'
);
select tests.clear_auth();

-- ── Linked partner: no partner policy on invites ─────────────────────────
select tests.authenticate_as(:'partner_id');
select is(
  (select count(*) from public.couple_invites where id = :'invite_id'::uuid),
  0::bigint,
  'I7: linked partner SELECT of inviter invite → 0 rows'
);

-- ── Ex-partner: immediate loss after unlink (same session) ───────────────
select public.unlink_couple();
select is(
  (select count(*) from public.couple_invites where id = :'invite_id'::uuid),
  0::bigint,
  'I8: ex-partner SELECT → 0 rows after unlink (same session)'
);
select tests.clear_auth();

-- ── Anon ─────────────────────────────────────────────────────────────────
select tests.authenticate_as_anon();
select is(
  (select count(*) from public.couple_invites),
  0::bigint,
  'I9: anon SELECT couple_invites → 0 rows'
);
select throws_ok(
  $$ insert into public.couple_invites (inviter_id, token_hash, expires_at)
     values (gen_random_uuid(), '\x9999', now() + interval '1 day') $$,
  '42501',
  null,
  'I10: anon INSERT denied'
);
select tests.clear_auth();

select * from finish();

rollback;