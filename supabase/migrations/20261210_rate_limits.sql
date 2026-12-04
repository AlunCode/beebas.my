-- R-17 (H8 / AP-13): DB-backed rate limiting — counter table + atomic RPC.
--
-- AP-13 (DECIDED 2026-12-04): DB-backed counter (no new vendor); thresholds
-- live in lib/security/rate-limit.ts (plan R-17 table). Keys are SHA-256
-- hashed by the app before reaching this table — no raw IP/email here
-- (Blueprint §11.3). RLS enabled with NO policies (service-role only; same
-- posture as billing_events).
--
-- Concurrency: a single INSERT … ON CONFLICT DO UPDATE serialises competing
-- hits on the row lock, so counts are exact (a limit of N admits exactly N).
-- Windows roll forward atomically when expired; rows older than 1 day are
-- purged opportunistically (longest window is 24h).
--
-- Rollback: drop this table + function and revert the call sites.

create table if not exists public.rate_limits (
  key text primary key,
  window_started_at timestamptz not null default now(),
  count integer not null default 0,
  expires_at timestamptz not null
);

alter table public.rate_limits enable row level security;
-- No policies on purpose: default deny for anon/authenticated.

create index if not exists idx_rate_limits_expires_at
  on public.rate_limits (expires_at);

-- Count one hit. Rolls the window when expired; returns allowed=false with
-- retry_after_sec once the count exceeds p_limit.
create or replace function public.rate_limit_hit(
  p_key text,
  p_limit integer,
  p_window_sec integer
)
returns table (allowed boolean, retry_after_sec integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := now();
  v_count integer;
  v_expires timestamptz;
begin
  delete from public.rate_limits where expires_at < v_now - interval '1 day';

  insert into public.rate_limits (key, window_started_at, count, expires_at)
  values (p_key, v_now, 1, v_now + make_interval(secs => p_window_sec))
  on conflict (key) do update
    set count = case
          when rate_limits.expires_at <= v_now then 1
          else rate_limits.count + 1
        end,
        window_started_at = case
          when rate_limits.expires_at <= v_now then v_now
          else rate_limits.window_started_at
        end,
        expires_at = case
          when rate_limits.expires_at <= v_now then v_now + make_interval(secs => p_window_sec)
          else rate_limits.expires_at
        end
  returning rate_limits.count, rate_limits.expires_at into v_count, v_expires;

  if v_count > p_limit then
    return query select false,
      greatest(0, ceil(extract(epoch from (v_expires - v_now))))::integer;
  else
    return query select true, 0;
  end if;
end;
$$;

-- Least privilege: service_role only (the app calls this through the admin
-- client); human roles must not drive counters directly.
revoke execute on function public.rate_limit_hit(text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.rate_limit_hit(text, integer, integer)
  to service_role;