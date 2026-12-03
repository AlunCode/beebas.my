-- R-09 (H4): debt-limit trigger must cover every NON-PAID status, not only
-- 'free' — a cancelled user could previously insert unlimited debts (live
-- exposure confirmed in docs/ops/reports/2026-12-recon.md §3).
--
-- AP-06 (DECIDED 2026-12-02): allow-list = pro | pro_lifetime |
-- planner_monthly | planner_annual. past_due maps to 'free' (webhook
-- behaviour kept) → limit applies. trialing maps to 'pro' → allowed.
--
-- Changes vs 001_initial_schema.sql body (plan: change only the predicate
-- + add the lock; everything else byte-compatible):
--   1. predicate: user_status = 'free'  →  user_status NOT IN (paid allow-list)
--   2. pg_advisory_xact_lock(hashtext(new.user_id)) before counting — closes
--      the race where two concurrent inserts both pass at count = 2.
-- Error message / SQLSTATE (P0001) preserved — UI may depend on them.
-- INSERT-time only: existing rows untouched; UPDATE/DELETE unaffected
-- (edit restriction is D-03 → enforced separately in R-39).
--
-- NULL status behaves like the legacy check (condition NULL → no block);
-- a bogus user_id fails the FK right after this trigger anyway.
--
-- Rollback: re-create the previous body from 001_initial_schema.sql
-- lines 128–148 (no data changes to revert).

create or replace function public.check_debt_limit()
returns trigger as $$
declare
  debt_count integer;
  user_status subscription_status;
begin
  -- Serialize concurrent inserts for this user (R-09 race guard)
  perform pg_advisory_xact_lock(hashtext(new.user_id::text));

  select subscription_status into user_status
  from public.users where id = new.user_id;

  -- AP-06 allow-list: only paid statuses may exceed 3 debts.
  if user_status not in ('pro', 'pro_lifetime', 'planner_monthly', 'planner_annual') then
    select count(*) into debt_count
    from public.debts where user_id = new.user_id;

    if debt_count >= 3 then
      raise exception 'Free plan allows a maximum of 3 debts. Upgrade to Pro for unlimited debts.';
    end if;
  end if;

  return new;
end;
$$ language plpgsql security definer;

