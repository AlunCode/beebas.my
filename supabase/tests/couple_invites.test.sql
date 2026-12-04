-- R-15 (H8 / AP-12): couple_invites — hashed, expiring, single-use tokens.
-- Plan §11 R-15 cases 2–12 (case 1 — 1,000 token generations — is vitest
-- in lib/security/__tests__/invite-token.test.ts). Hashes are passed as
-- fixed bytea literals: this repo has no pgcrypto, so the app does the
-- sha256 and the DB only compares digests.
-- Docker start → run → stop per docs/testing/db-tests.md RAM rule.

begin;

select plan(26);

select tests.clear_auth();

-- ── Actors ───────────────────────────────────────────────────────────────
select tests.create_user('r15-a-inv@example.com')      as a_inv      \gset
select tests.create_user('r15-b-bound@example.com')    as b_bound    \gset
select tests.create_user('r15-c-wrong@example.com')    as c_wrong    \gset
select tests.create_user('r15-inv-r@example.com')      as inv_r      \gset
select tests.create_user('r15-r1@example.com')         as r1         \gset
select tests.create_user('r15-r2@example.com')         as r2         \gset
select tests.create_user('r15-inv-x@example.com')      as inv_x      \gset
select tests.create_user('r15-x-redeem@example.com')   as x_redeem   \gset
select tests.create_user('r15-inv-v@example.com')      as inv_v      \gset
select tests.create_user('r15-v-redeem@example.com')   as v_redeem   \gset
select tests.create_user('r15-self-inv@example.com')   as self_inv   \gset
select tests.create_user('r15-linked-i@example.com')   as linked_i   \gset
select tests.create_user('r15-linked-e@example.com')   as linked_e   \gset
select tests.create_user('r15-linked-inv@example.com') as linked_inv \gset
select tests.create_user('r15-fresh-e@example.com')    as fresh_e    \gset
select tests.create_user('r15-inv-two@example.com')    as inv_two    \gset

-- Pre-link states for T8 (one-directional is enough — the RPC only reads
-- the caller's/inviter's own partner_id).
update public.users set partner_id = :'linked_i'   where id = :'linked_e';
update public.users set partner_id = :'fresh_e'    where id = :'linked_inv';

-- ── Invites (created by each inviter through the RPC) ────────────────────
-- A's invite is EMAIL-BOUND (owner decision 2026-12-04): hash 0aa1.
select tests.authenticate_as(:'a_inv');
select public.create_couple_invite(:'a_inv', '\x0a01'::bytea, '\x0aa1'::bytea);
select tests.clear_auth();

select tests.authenticate_as(:'inv_r');
select public.create_couple_invite(:'inv_r', '\x0b02'::bytea);
select tests.clear_auth();

select tests.authenticate_as(:'inv_x');
select public.create_couple_invite(:'inv_x', '\x0c03'::bytea);
select tests.clear_auth();

select tests.authenticate_as(:'inv_v');
select public.create_couple_invite(:'inv_v', '\x0d04'::bytea);
select tests.clear_auth();

select tests.authenticate_as(:'self_inv');
select public.create_couple_invite(:'self_inv', '\x0e05'::bytea);
select tests.clear_auth();

select tests.authenticate_as(:'linked_i');
select public.create_couple_invite(:'linked_i', '\x0f06'::bytea);
select tests.clear_auth();

select tests.authenticate_as(:'linked_inv');
select public.create_couple_invite(:'linked_inv', '\x1007'::bytea);
select tests.clear_auth();

select tests.authenticate_as(:'inv_two');
select public.create_couple_invite(:'inv_two', '\x1108'::bytea);
select public.create_couple_invite(:'inv_two', '\x1209'::bytea);
select tests.clear_auth();

-- Expired / revoked fixtures (superuser state changes).
update public.couple_invites set expires_at = now() - interval '1 day'
  where token_hash = '\x0c03'::bytea;
update public.couple_invites set revoked_at = now()
  where token_hash = '\x0d04'::bytea;

-- ── S1 + S2: no plaintext token anywhere (plan test 2) ───────────────────
select is(
  (select count(*) from information_schema.columns
    where table_schema = 'public' and table_name = 'couple_invites'
      and column_name = 'token'),
  0::bigint,
  'S1: no plaintext token column exists'
);
select is(
  (select oidvectortypes(p.proargtypes)
     from pg_proc p
    where p.oid = 'public.create_couple_invite(uuid, bytea, bytea)'::regprocedure::oid),
  'uuid, bytea, bytea',
  'S2: create_couple_invite accepts only hashes (no plaintext token arg)'
);

-- ── S3: no direct writes to the table (plan: RPCs only) ──────────────────
select tests.authenticate_as(:'b_bound');
select throws_ok(
  format(
    'insert into public.couple_invites (inviter_id, token_hash, expires_at)'
    || ' values (%L, %L, now() + interval ''1 day'')',
    :'b_bound', '\x9999'),
  '42501',
  null,
  'S3: authenticated direct INSERT into couple_invites denied (RLS)'
);

-- ── S4: inviter view exposes no token_hash (plan: SELECT without hash) ───
select is(
  (select array_agg(column_name::text order by column_name)
     from information_schema.columns
    where table_schema = 'public' and table_name = 'couple_invites_public'),
  array['consumed_at','consumed_by','created_at','expires_at','id',
        'inviter_id','revoked_at']::text[],
  'S4: couple_invites_public view exposes no token_hash'
);
select tests.clear_auth();

-- ── T3: email binding — right recipient sees the inviter (owner 2026-12-04)
select tests.authenticate_as(:'b_bound');
select is(
  (select count(*) from public.lookup_inviter_by_token('\x0a01'::bytea, '\x0aa1'::bytea)),
  1::bigint,
  'T3a: bound invite → correct recipient sees exactly one inviter row'
);
select is(
  (select email from public.lookup_inviter_by_token('\x0a01'::bytea, '\x0aa1'::bytea)),
  'r15-a-inv@example.com',
  'T3b: the inviter shown is the real inviter'
);

-- Wrong recipient → identical empty response as an invalid token (no oracle).
select tests.clear_auth();
select tests.authenticate_as(:'c_wrong');
select is(
  (select count(*) from public.lookup_inviter_by_token('\x0a01'::bytea, '\x0bb2'::bytea)),
  0::bigint,
  'T3c: bound invite → wrong recipient gets the generic empty response'
);
select tests.clear_auth();

-- ── T4 + T7: single-use + concurrency (plan tests 4 and 7) ───────────────
select tests.authenticate_as(:'r1');
select lives_ok(
  $$ select public.link_couple('\x0b02'::bytea, '\x0cc3'::bytea) $$,
  'T4a: first redemption succeeds'
);
select tests.clear_auth();

select is(
  (select subscription_status::text from public.users where id = :'r1'),
  'pro',
  'T4b: token path grants pro to a free invitee (R-10 rule intact)'
);

select tests.authenticate_as(:'r2');
select throws_ok(
  $$ select public.link_couple('\x0b02'::bytea, '\x0dd4'::bytea) $$,
  'P0001',
  'Invalid or expired invite link',
  'T4c: second redemption of the same token fails with the generic error'
);
select tests.clear_auth();

select is(
  (select subscription_status::text from public.users where id = :'r2'),
  'free',
  'T4d: the failed redeemer is untouched'
);

-- Consumed token no longer resolves (same generic empty as invalid).
select tests.authenticate_as(:'r2');
select is(
  (select count(*) from public.lookup_inviter_by_token('\x0b02'::bytea, '\x0dd4'::bytea)),
  0::bigint,
  'T4e: consumed invite lookup → empty'
);
select tests.clear_auth();

select ok(
  (select pg_get_functiondef('public.link_couple(bytea, bytea)'::regprocedure::oid)
     like '%for update%'),
  'T7: redemption locks the invite row (FOR UPDATE) so concurrent redeemers serialise'
);

-- ── T5: expired token → generic failure (plan test 5) ────────────────────
select tests.authenticate_as(:'x_redeem');
select is(
  (select count(*) from public.lookup_inviter_by_token('\x0c03'::bytea, '\x0ee5'::bytea)),
  0::bigint,
  'T5a: expired invite lookup → empty'
);
select throws_ok(
  $$ select public.link_couple('\x0c03'::bytea, '\x0ee5'::bytea) $$,
  'P0001',
  'Invalid or expired invite link',
  'T5b: expired invite redeem → generic error'
);
select tests.clear_auth();

-- ── T6: revoked token → generic failure (plan test 6) ────────────────────
select tests.authenticate_as(:'v_redeem');
select is(
  (select count(*) from public.lookup_inviter_by_token('\x0d04'::bytea, '\x0ff6'::bytea)),
  0::bigint,
  'T6a: revoked invite lookup → empty'
);
select throws_ok(
  $$ select public.link_couple('\x0d04'::bytea, '\x0ff6'::bytea) $$,
  'P0001',
  'Invalid or expired invite link',
  'T6b: revoked invite redeem → generic error'
);
select tests.clear_auth();

-- ── T8: self-redeem and already-linked states (plan test 8) ──────────────
select tests.authenticate_as(:'self_inv');
select throws_ok(
  $$ select public.link_couple('\x0e05'::bytea, '\x1007'::bytea) $$,
  'P0001',
  'You cannot accept your own invite',
  'T8a: self-redeem fails'
);
select tests.clear_auth();

select tests.authenticate_as(:'linked_e');
select throws_ok(
  $$ select public.link_couple('\x0f06'::bytea, '\x1108'::bytea) $$,
  'P0001',
  'You are already linked with a partner',
  'T8b: already-linked invitee fails'
);
select tests.clear_auth();

select tests.authenticate_as(:'fresh_e');
select throws_ok(
  $$ select public.link_couple('\x1007'::bytea, '\x1209'::bytea) $$,
  'P0001',
  'This person is already linked with a partner',
  'T8c: already-linked inviter fails'
);
select tests.clear_auth();

-- ── T9: lookup rate-limit threshold (plan test 9; R-17 lookupInvite) ─────
do $$
begin
  for i in 1..100 loop
    perform public.rate_limit_hit('lookupInvite:t9-ip', 20, 600);
  end loop;
end $$;
select is(
  (select allowed from public.rate_limit_hit('lookupInvite:t9-ip', 20, 600)),
  false,
  'T9: lookup blocked after the R-17 threshold (20 / 10 min)'
);

-- ── T10: a second invite revokes the first (plan test 10) ────────────────
select tests.authenticate_as(:'b_bound');
select is(
  (select count(*) from public.lookup_inviter_by_token('\x1108'::bytea, '\x0aa1'::bytea)),
  0::bigint,
  'T10a: first invite unusable after the inviter created a second one'
);
select is(
  (select count(*) from public.lookup_inviter_by_token('\x1209'::bytea, '\x0aa1'::bytea)),
  1::bigint,
  'T10b: second invite is the active one'
);
select tests.clear_auth();

-- ── T11: unauthenticated redeem → denied (plan test 11) ──────────────────
select tests.authenticate_as_anon();
select throws_ok(
  $$ select public.link_couple('\x1108'::bytea, '\x0aa1'::bytea) $$,
  '42501',
  null,
  'T11: anon EXECUTE on link_couple denied'
);
select tests.clear_auth();

-- ── T12: legacy codes dead after cut-over (plan test 12 + AP-12) ─────────
select is(
  (select count(*) from public.users where couple_invite_code is not null),
  0::bigint,
  'T12a: all legacy 8-char codes invalidated at cut-over'
);
select tests.authenticate_as(:'b_bound');
select is(
  (select count(*) from public.lookup_inviter('ZZZZ9999')),
  0::bigint,
  'T12b: legacy lookup for any code → empty'
);
select tests.clear_auth();

select * from finish();

rollback;