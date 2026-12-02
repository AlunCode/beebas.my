-- R-05 / H4 — cancelled users exceeding the 3-debt Free limit.
-- READ ONLY. Run in Supabase SQL editor (production).

begin transaction read only;

-- All cancelled users with > 3 debts (the trigger gap).
select
  u.id as user_id,
  u.subscription_status as db_status,
  count(d.id) as debt_count,
  max(d.created_at) as latest_debt_created_at,
  min(d.created_at) as earliest_debt_created_at
from public.users u
join public.debts d on d.user_id = u.id
where u.subscription_status = 'cancelled'
group by u.id, u.subscription_status
having count(d.id) > 3
order by debt_count desc;

-- Aggregate for the report
select
  count(*) filter (where u.subscription_status = 'cancelled') as cancelled_users_total,
  count(*) filter (
    where u.subscription_status = 'cancelled' and dc.cnt > 3
  ) as h4_cancelled_over_limit,
  coalesce(sum(dc.cnt) filter (
    where u.subscription_status = 'cancelled' and dc.cnt > 3
  ), 0) as h4_debts_in_scope
from public.users u
left join lateral (
  select count(*) as cnt from public.debts d where d.user_id = u.id
) dc on true;

-- Per-user debt created_at timeline for Stripe cancellation comparison
-- (stripe-audit.mjs will print subscription.canceled_at; compare here).
select
  u.id as user_id,
  d.id as debt_id,
  d.created_at as debt_created_at,
  d.name as debt_label
from public.users u
join public.debts d on d.user_id = u.id
where u.subscription_status = 'cancelled'
order by u.id, d.created_at;

rollback;
