-- R-28 (AP-27, D-05): ARCHIVE instead of destroy — "mark as paid" must never
-- delete financial history (plan: no user financial history destroyed).
--
-- Additive + nullable: existing rows untouched (NULL = active). Every active
-- query filters `archived_at IS NULL`; archived rows stay for history,
-- exports and milestone totals. User-initiated deleteDebt remains a real
-- delete (unchanged).
--
-- Rollback: revert app code first, then:
--   alter table public.debts drop column archived_at;
-- (check_debt_limit: re-create the body from 20261202_..._cancelled.sql)

alter table public.debts
  add column if not exists archived_at timestamptz;

comment on column public.debts.archived_at is
  'Set by markDebtPaid (archive, AP-27). NULL = active. Archived rows are excluded from totals, schedule and the free-plan debt limit; kept for history and exports.';

-- check_debt_limit: count ACTIVE debts only (same body as 20261202 except
-- the count predicate) — archived debts must not consume the 3-debt limit.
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
    from public.debts
    where user_id = new.user_id and archived_at is null;

    if debt_count >= 3 then
      raise exception 'Free plan allows a maximum of 3 debts. Upgrade to Pro for unlimited debts.';
    end if;
  end if;

  return new;
end;
$$ language plpgsql security definer;