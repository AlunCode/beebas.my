-- R-40 (D-09): enforce the lifetime "first 100" cap atomically.
--
-- D-09 (DECIDED 2026-12-18): enforce the cap; remove the lifetime pricing
-- from the pricing page once it is reached. The cap counts paid lifetime
-- purchasers PLUS in-flight checkout reservations (sessions created but not
-- yet paid), and the check is serialised by a transaction-scoped advisory
-- lock so two concurrent checkouts at count 99 cannot both succeed.
--
-- Flow:
--   1. Checkout (mode=payment): reserve_lifetime_slot() atomically reserves
--      a slot for the caller (auth.uid()) and returns false when sold out.
--      The reservation is released on payment confirmation (webhook) or
--      expires after the TTL (aligned with the Stripe session lifetime).
--   2. Webhook checkout.session.completed (paid): confirm_lifetime_reservation()
--      re-checks under the lock and clears the reservation before the status
--      is written to pro_lifetime (see process-event.ts).
--   3. Webhook checkout.session.expired: release_lifetime_reservation() frees
--      the slot early for abandoned checkouts (see process-event.ts).
--   4. Pricing page: get_lifetime_cap_state() renders sold-out messaging.
--
-- RLS: enabled with NO policies on lifetime_reservations (server-only; the
-- SECURITY DEFINER functions own all access). Same posture as rate_limits.
--
-- Rollback: drop the table + functions and revert the call sites (checkout
-- route, process-event.ts, webhook route, pricing page).

create table if not exists public.lifetime_reservations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create index if not exists idx_lifetime_reservations_expires_at
  on public.lifetime_reservations (expires_at);
create index if not exists idx_lifetime_reservations_user
  on public.lifetime_reservations (user_id);

alter table public.lifetime_reservations enable row level security;
-- No policies on purpose: default deny for anon/authenticated. All access is
-- via the SECURITY DEFINER functions below (owned by postgres, which bypasses
-- RLS as the table owner). Same posture as public.rate_limits.

-- The hard cap (D-09: "first 100") is 100, applied in the functions below.

-- Atomically reserve a lifetime slot for the caller. Returns false when sold
-- out. Serialised by pg_advisory_xact_lock so concurrent reservations at the
-- cap boundary cannot both succeed. Holds one active reservation per caller
-- (re-checkout replaces rather than adds). Called by the checkout route with
-- the authenticated client; auth.uid() is the caller.
create or replace function public.reserve_lifetime_slot(
  p_ttl_seconds integer default 86400
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_count integer;
begin
  -- Only authenticated callers reserve; no anonymous reservations.
  if v_user is null then
    return false;
  end if;

  -- Serialise every cap decision: concurrent checkouts queue on this lock
  -- and see each other's reservations once it is released.
  perform pg_advisory_xact_lock(hashtext('lifetime_first100_cap'));

  -- Opportunistic purge of abandoned/expired reservations.
  delete from public.lifetime_reservations where expires_at < now();

  -- One active reservation per caller: replace, never stack.
  delete from public.lifetime_reservations where user_id = v_user;

  -- Paid purchasers + unexpired in-flight reservations (in-flight sessions).
  select
    (select count(*) from public.users where subscription_status = 'pro_lifetime')
    + (select count(*) from public.lifetime_reservations where expires_at > now())
  into v_count;

  if v_count >= 100 then
    return false;
  end if;

  insert into public.lifetime_reservations (user_id, expires_at)
  values (v_user, now() + make_interval(secs => p_ttl_seconds));

  return true;
end;
$$;

-- Confirm on successful payment: re-check under the lock, then clear the
-- reservation (the caller is about to become a purchaser). Idempotent when the
-- user is already pro_lifetime (duplicate/retried delivery).
-- Returns false when there is no valid reservation AND the cap is full —
-- the webhook then refuses to grant (strict cap; reconcile manually).
create or replace function public.confirm_lifetime_reservation(p_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_purchasers integer;
begin
  -- Webhook context (service_role); explicit p_user_id, no auth.uid().
  perform pg_advisory_xact_lock(hashtext('lifetime_first100_cap'));

  delete from public.lifetime_reservations where expires_at < now();

  if exists (
    select 1 from public.users
    where id = p_user_id and subscription_status = 'pro_lifetime'
  ) then
    -- Already a purchaser (duplicate delivery) — idempotent.
    delete from public.lifetime_reservations where user_id = p_user_id;
    return true;
  end if;

  if exists (
    select 1 from public.lifetime_reservations
    where user_id = p_user_id and expires_at > now()
  ) then
    -- Valid in-flight reservation: clear it; the webhook grants pro_lifetime.
    delete from public.lifetime_reservations where user_id = p_user_id;
    return true;
  end if;

  -- No valid reservation (expired/never reserved). Re-check the cap under the
  -- lock: if there is room, reclaim the slot and grant; if full, refuse.
  select count(*) into v_purchasers
  from public.users
  where subscription_status = 'pro_lifetime';

  if v_purchasers >= 100 then
    return false;
  end if;

  -- Room available: reclaim the slot so the grant cannot overshoot.
  insert into public.lifetime_reservations (user_id, expires_at)
  values (p_user_id, now() + interval '1 hour');
  return true;
end;
$$;

-- Release a reservation early (e.g. checkout.session.expired). No-op if none.
create or replace function public.release_lifetime_reservation(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.lifetime_reservations where user_id = p_user_id;
end;
$$;

-- Read-only aggregate for the pricing page (sold-out messaging). Safe for
-- anon: returns aggregate counts only, no PII.
create or replace function public.get_lifetime_cap_state()
returns table (
  lifetime_purchasers integer,
  inflight_reservations integer,
  remaining integer,
  sold_out boolean
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_purchasers integer;
  v_inflight integer;
begin
  select count(*) into v_purchasers
  from public.users where subscription_status = 'pro_lifetime';
  select count(*) into v_inflight
  from public.lifetime_reservations where expires_at > now();

  return query
  select v_purchasers,
         v_inflight,
         greatest(0, 100 - v_purchasers - v_inflight),
         (v_purchasers + v_inflight >= 100);
end;
$$;

-- Least privilege:
--   reserve_lifetime_slot — authenticated (checkout route) + service_role.
--   confirm/release       — service_role only (webhook via admin client).
--   get_lifetime_cap_state — anon/authenticated/service_role (public pricing).
revoke execute on function public.reserve_lifetime_slot(integer) from public, anon;
grant execute on function public.reserve_lifetime_slot(integer)
  to authenticated, service_role;

revoke execute on function public.confirm_lifetime_reservation(uuid) from public, anon, authenticated;
grant execute on function public.confirm_lifetime_reservation(uuid) to service_role;

revoke execute on function public.release_lifetime_reservation(uuid) from public, anon, authenticated;
grant execute on function public.release_lifetime_reservation(uuid) to service_role;

revoke execute on function public.get_lifetime_cap_state() from public;
grant execute on function public.get_lifetime_cap_state()
  to anon, authenticated, service_role;