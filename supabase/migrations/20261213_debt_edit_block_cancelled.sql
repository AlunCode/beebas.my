-- R-39 (D-03): block UPDATE of debts for non-paid statuses (cancelled, free).
-- Cancelled/free users can still SELECT, DELETE, and export — only UPDATE is blocked.
-- Paid statuses (pro, pro_lifetime, planner_monthly, planner_annual) may UPDATE freely.
-- D-03 decided 2026-12-18: block edits after cancellation.
--
-- Defense in depth: the existing "debts: own rows" RLS policy (for all,
-- using auth.uid() = user_id) still lets the owner reach their own row;
-- this BEFORE UPDATE trigger raises before any write when the owner's
-- status is not in the paid allow-list.
--
-- Error uses SQLSTATE 42501 (insufficient_privilege) so client-side error
-- handling can treat it like an RLS denial.
--
-- Rollback: drop the trigger and function (no data changes).

create or replace function public.check_debt_edit_allowed()
returns trigger as $$
declare
  user_status public.subscription_status;
begin
  select subscription_status into user_status
  from public.users where id = new.user_id;

  -- AP-06 allow-list: only paid statuses may edit debts.
  if user_status not in ('pro', 'pro_lifetime', 'planner_monthly', 'planner_annual') then
    raise exception 'Debt edits are blocked for % status. Upgrade to Pro to edit debts.', user_status
      using errcode = '42501';
  end if;

  return new;
end;
$$ language plpgsql security definer
set search_path = public, extensions;

create trigger enforce_debt_edit_allowed
  before update on public.debts
  for each row execute function public.check_debt_edit_allowed();

comment on trigger enforce_debt_edit_allowed on public.debts is
  'R-39 (D-03): block UPDATE of debts when owner status is not in paid allow-list (free/cancelled cannot edit).';
