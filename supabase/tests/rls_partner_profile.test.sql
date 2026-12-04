-- R-14 (AP-11): partner access to the users row is narrowed to id+email
-- through get_partner_profile(); the partner SELECT policy is dropped.
-- Plan §11 R-14 cases 1–6.
-- Docker start → run → stop per docs/testing/db-tests.md RAM rule.

begin;

select plan(9);

select tests.clear_auth();

-- ── Setup: A ↔ B linked; B holds sensitive columns to prove they hide ────
select tests.create_user('r14-a@example.com') as a \gset
select tests.create_user('r14-b@example.com') as b \gset
select tests.create_user('r14-c@example.com') as c \gset

update public.users set partner_id = :'b' where id = :'a';
update public.users
   set partner_id = :'a',
       stripe_customer_id = 'cus_secret_b',
       couple_invite_code = 'SECRET12'
 where id = :'b';

-- ── T1: linked partner calls the RPC → only approved fields (case 1) ─────
select tests.authenticate_as(:'a');
select is(
  (select email from public.get_partner_profile()),
  'r14-b@example.com',
  'T1a: linked partner calls get_partner_profile() → partner email'
);
select is(
  (select p.proargnames
     from pg_proc p
    where p.oid = 'public.get_partner_profile()'::regprocedure::oid),
  array['id', 'email']::text[],
  'T1b: RPC exposes exactly id + email (AP-11 field set)'
);

-- ── T2: direct SELECT of the partner row → 0 rows (case 2) ───────────────
select is(
  (select count(*) from public.users where id = :'b'::uuid),
  0::bigint,
  'T2: partner SELECT on users (stripe_customer_id …) → 0 rows'
);
select is(
  (select count(*) from public.users
    where id = :'b'::uuid and couple_invite_code is not null),
  0::bigint,
  'T2b: partner couple_invite_code unreadable'
);

-- ── T6: recursion regression — linked user reads users fine (case 6) ─────
select is(
  (select count(*) from public.users where id = :'a'::uuid),
  1::bigint,
  'T6: linked user SELECT own row works (no infinite recursion)'
);
select is(
  (select count(*) from public.users),
  1::bigint,
  'T6b: linked user sees only their own row in users'
);

-- ── T3: after unlink the RPC returns nothing (case 3) ────────────────────
select tests.clear_auth();
update public.users set partner_id = null where id in (:'a', :'b');

select tests.authenticate_as(:'a');
select is(
  (select count(*) from public.get_partner_profile()),
  0::bigint,
  'T3: after unlink get_partner_profile() returns nothing'
);
select tests.clear_auth();

-- ── T4: never-linked user → nothing (case 4) ─────────────────────────────
select tests.authenticate_as(:'c');
select is(
  (select count(*) from public.get_partner_profile()),
  0::bigint,
  'T4: unrelated (never-linked) user → nothing'
);
select tests.clear_auth();

-- ── T5: anon → permission denied (case 5) ────────────────────────────────
select tests.authenticate_as_anon();
select throws_ok(
  'select * from public.get_partner_profile()',
  '42501',
  null,
  'T5: anon EXECUTE on get_partner_profile() denied'
);
select tests.clear_auth();

select * from finish();

rollback;