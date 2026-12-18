-- R-40 (D-09): lifetime "first 100" cap — reservation semantics.
--
-- The cap counts paid lifetime purchasers PLUS in-flight checkout
-- reservations, decided under a transaction-scoped advisory lock so
-- concurrent checkouts cannot overshoot. These tests prove the deterministic
-- boundary and counting behaviour of reserve/confirm/release + the cap-state
-- view. The true two-session race is guarded by pg_advisory_xact_lock
-- (see the structural test below and the repo's debt_limit A6 precedent).
--
-- Docker start → run → stop per docs/testing/db-tests.md RAM rule.

-- Idempotent: clear leftover lifetime/race test users from prior runs
-- (autocommit, before the rollback-wrapped assertions) so the cap baseline is
-- exactly the 99 purchasers created below, regardless of execution order.
delete from auth.users
where email like 'lifetime-%@example.com'
   or email like 'race-%@example.com';

begin;

select no_plan();

select tests.clear_auth();

-- ── Setup: 99 lifetime purchasers (cap boundary, one slot short) ──────────
do $$
declare
  i integer;
  v_id uuid;
begin
  for i in 1..99 loop
    v_id := tests.create_user('lifetime-purchaser-' || i || '@example.com');
    update public.users set subscription_status = 'pro_lifetime' where id = v_id;
  end loop;
end $$;

select tests.create_user('lifetime-buyer-1@example.com') as buyer1 \gset
select tests.create_user('lifetime-buyer-2@example.com') as buyer2 \gset
select tests.create_user('lifetime-buyer-3@example.com') as buyer3 \gset
select tests.create_user('lifetime-buyer-4@example.com') as buyer4 \gset

-- Helper: reserve as the current authenticated user and capture the boolean.
-- (Uses the SECURITY DEFINER reserve_lifetime_slot granted to authenticated.)

-- ── 1: below cap → reserve succeeds (99 purchasers, 0 inflight) ───────────
select tests.authenticate_as(:'buyer1');
select public.reserve_lifetime_slot(86400) as reserved \gset
select is(:'reserved'::boolean, true, '1: below cap (99) — reserve succeeds');
select tests.clear_auth();

-- ── 2: cap reached (99 purchasers + 1 inflight = 100) → reserve denied ────
select tests.authenticate_as(:'buyer2');
select public.reserve_lifetime_slot(86400) as reserved \gset
select is(:'reserved'::boolean, false, '2: cap reached (99+1 inflight=100) — reserve denied');
select tests.clear_auth();

-- ── 3: releasing the in-flight slot frees capacity ────────────────────────
select public.release_lifetime_reservation(:'buyer1');
select tests.authenticate_as(:'buyer2');
select public.reserve_lifetime_slot(86400) as reserved \gset
select is(:'reserved'::boolean, true, '3: after release, reserve succeeds (99+1=100)');
select tests.clear_auth();

-- ── 4: expired reservations do NOT count ──────────────────────────────────
-- Clean all reservations, then leave one EXPIRED reservation behind; a fresh
-- buyer must still fit (99 purchasers, expired ignored).
delete from public.lifetime_reservations;
insert into public.lifetime_reservations (user_id, expires_at)
values (:'buyer1', now() - interval '1 hour');
select tests.authenticate_as(:'buyer4');
select public.reserve_lifetime_slot(86400) as reserved \gset
select is(:'reserved'::boolean, true, '4: expired reservation not counted — reserve succeeds');
select tests.clear_auth();

-- ── 5: one active reservation per caller (re-checkout replaces, not stacks) ─
delete from public.lifetime_reservations;
select tests.authenticate_as(:'buyer1');
select public.reserve_lifetime_slot(86400) as r1 \gset
select public.reserve_lifetime_slot(86400) as r2 \gset
select is(:'r1'::boolean, true, '5a: first reserve succeeds');
select is(:'r2'::boolean, true, '5b: re-reserve for same caller succeeds (replaces)');
select tests.clear_auth();
-- Count as superuser (authenticated has no SELECT on lifetime_reservations).
select is(
  (select count(*) from public.lifetime_reservations where user_id = :'buyer1'),
  1::bigint,
  '5c: caller holds exactly one reservation (not stacked)'
);
select is(
  (select count(*) from public.lifetime_reservations where expires_at > now()),
  1::bigint,
  '5d: total in-flight reservations still 1 (cap not double-counted per user)'
);
select tests.clear_auth();

-- ── 6: confirm with a valid reservation clears it and returns true ────────
delete from public.lifetime_reservations;
select tests.authenticate_as(:'buyer1');
select public.reserve_lifetime_slot(86400) as reserved \gset
select is(:'reserved'::boolean, true, '6a: buyer1 reserves (valid in-flight)');
select tests.clear_auth();
select is(
  (select count(*) from public.lifetime_reservations where user_id = :'buyer1'),
  1::bigint,
  '6b: reservation present before confirm'
);
select public.confirm_lifetime_reservation(:'buyer1') as confirmed \gset
select is(:'confirmed'::boolean, true, '6c: confirm with valid reservation returns true');
select is(
  (select count(*) from public.lifetime_reservations where user_id = :'buyer1'),
  0::bigint,
  '6d: confirm clears the reservation'
);

-- ── 7: confirm is idempotent when already a purchaser ─────────────────────
update public.users set subscription_status = 'pro_lifetime' where id = :'buyer1';
select public.confirm_lifetime_reservation(:'buyer1') as confirmed \gset
select is(:'confirmed'::boolean, true, '7: confirm on already-purchaser is idempotent (true)');

-- ── 8: confirm refuses when cap full and no valid reservation ─────────────
-- 99 base purchasers + buyer1 (now a purchaser) = 100. buyer3 has no
-- reservation and the cap is full → confirm must refuse (false).
delete from public.lifetime_reservations;
select public.confirm_lifetime_reservation(:'buyer3') as confirmed \gset
select is(:'confirmed'::boolean, false, '8: confirm refuses when cap full and no reservation');

-- ── 9: cap-state view reflects purchasers + inflight ──────────────────────
delete from public.lifetime_reservations;
-- 99 base purchasers, buyer1 is a purchaser (100 total). No reservations.
select is(
  (select sold_out from public.get_lifetime_cap_state()),
  true,
  '9a: cap state reports sold_out at 100 purchasers'
);
select is(
  (select remaining from public.get_lifetime_cap_state()),
  0,
  '9b: cap state reports remaining 0 at cap'
);

-- ── 10: structural — reserve takes the advisory lock (race guard) ─────────
select ok(
  exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'reserve_lifetime_slot'
      and pg_get_functiondef(p.oid) like '%pg_advisory_xact_lock%'
  ),
  '10: reserve_lifetime_slot takes pg_advisory_xact_lock (concurrent-insert race guard)'
);

-- ── 11: get_lifetime_cap_state is executable by anon (public pricing) ─────
select tests.authenticate_as_anon();
select ok(
  (select count(*) from public.get_lifetime_cap_state()) = 1,
  '11: get_lifetime_cap_state callable by anon for the public pricing page'
);
select tests.clear_auth();

select * from finish();

rollback;