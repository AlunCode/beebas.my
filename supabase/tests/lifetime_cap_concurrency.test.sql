-- R-40 (D-09): genuine two-session race — two concurrent lifetime checkouts
-- at count 99 must not both succeed.
--
-- This file is NOT wrapped in a rollback transaction: dblink opens independent
-- sessions, which only see COMMITTED data. Setup autocommits; the race runs
-- across two dblink connections; cleanup removes the test users at the end
-- (auth.users delete cascades to public.users + lifetime_reservations).
--
-- Runner: supabase test db  (start/stop stack per docs/testing/db-tests.md)

create extension if not exists dblink;

-- Idempotent: clear leftovers from any prior crashed run before setting up
-- (autocommit). auth.users delete cascades to public.users + reservations.
delete from auth.users where email like 'race-%@example.com';

-- ── Setup: 99 lifetime purchasers + 2 racers (committed, visible to dblink) ─
do $$
declare
  i integer;
  v_id uuid;
begin
  for i in 1..99 loop
    v_id := tests.create_user('race-purchaser-' || i || '@example.com');
    update public.users set subscription_status = 'pro_lifetime' where id = v_id;
  end loop;
end $$;

select tests.create_user('race-b@example.com') as buyer_b \gset
select tests.create_user('race-c@example.com') as buyer_c \gset

-- ── Two independent sessions on the same database ──────────────────────────
-- Build the connection string from THIS session's server endpoint (the test
-- runner may run in a container where 127.0.0.1:54322 is not the db's
-- internal address), so dblink reaches the same instance. host() strips any
-- CIDR mask inet_server_addr() may carry.
select format(
  'host=%s port=%s dbname=%s user=%s password=postgres',
  coalesce(host(inet_server_addr()), 'localhost'),
  inet_server_port(),
  current_database(),
  current_user
) as connstr \gset
select dblink_connect('b', :'connstr');
select dblink_connect('c', :'connstr');

-- Session B: reserve first (99 < 100 → true) and HOLD the advisory lock
-- without committing. Simulate checkout B creating its session first. The
-- reserve RPC is auth.uid()-scoped, so set a JWT claim for buyer_b (the
-- dblink session is superuser; the SECURITY DEFINER function reads the JWT).
select dblink_exec('b', 'BEGIN');
select dblink_exec('b', format('SET LOCAL request.jwt.claims = %L',
  json_build_object('sub', :'buyer_b', 'role', 'authenticated')::text));
select b_res from dblink('b', 'SELECT public.reserve_lifetime_slot(86400)') as t(b_res boolean) \gset

-- Session C: attempts a reserve ASYNCHRONOUSLY — it must BLOCK on B's
-- transaction-scoped advisory lock (both at count 99, the exact R-40 race).
select dblink_exec('c', 'BEGIN');
select dblink_exec('c', format('SET LOCAL request.jwt.claims = %L',
  json_build_object('sub', :'buyer_c', 'role', 'authenticated')::text));
select dblink_send_query('c', 'SELECT public.reserve_lifetime_slot(86400)');

-- Commit B: releases the lock. C unblocks, re-counts (99 purchasers + B's
-- in-flight reservation = 100) and must be refused.
select dblink_exec('b', 'COMMIT');
select c_res from dblink_get_result('c') as t(c_res boolean) \gset
-- Drain the async result set (second call returns 0 rows when complete) so
-- connection c is idle before the next command/disconnect.
select count(*) as c_drained from dblink_get_result('c') as t(c_res boolean);

-- ── Assertions: exactly one winner — no oversell ───────────────────────────
select no_plan();
select is(:'b_res'::boolean, true, 'race: session B (first) wins the slot');
select is(:'c_res'::boolean, false, 'race: session C blocked, then refused at cap 100');
select is(
  (select count(*) from public.lifetime_reservations
   where user_id = :'buyer_b' and expires_at > now()),
  1::bigint,
  'race: B holds the single in-flight reservation'
);
select is(
  (select count(*) from public.lifetime_reservations
   where user_id = :'buyer_c' and expires_at > now()),
  0::bigint,
  'race: C holds no reservation (was refused)'
);

-- ── Cleanup (delete auth.users cascades to public.users + reservations) ────
delete from public.lifetime_reservations
where user_id in (:'buyer_b', :'buyer_c');
delete from auth.users
where email like 'race-purchaser-%@example.com'
   or email in (:'buyer_b', :'buyer_c');

select dblink_disconnect('b');
select dblink_disconnect('c');

select * from finish();