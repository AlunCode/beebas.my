-- R-05 / H1+H2 — candidates whose DB status may not match Stripe.
-- READ ONLY. Run in Supabase SQL editor (production).
-- Last result set: JSON array for scripts/recon/stripe-audit.mjs

begin transaction read only;

-- H1/H2 core: has a Stripe customer but DB says free (should usually be paid
-- or have no customer). Also cancelled with a customer (check end date vs debts).
select
  u.id as user_id,
  u.stripe_customer_id,
  u.subscription_status as db_status,
  u.couple_invitee,
  u.created_at
from public.users u
where u.stripe_customer_id is not null
  and u.subscription_status in ('free', 'cancelled')
order by u.created_at;

-- Aggregate counts for the report
select
  count(*) filter (where subscription_status = 'free' and stripe_customer_id is not null)
    as h1_free_with_stripe_customer,
  count(*) filter (where subscription_status = 'cancelled' and stripe_customer_id is not null)
    as h2_cancelled_with_stripe_customer,
  count(*) filter (where subscription_status = 'pro_lifetime')
    as pro_lifetime_total,
  count(*) filter (where subscription_status = 'pro')
    as pro_total,
  count(*) filter (where subscription_status in ('planner_monthly', 'planner_annual'))
    as planner_total
from public.users;

-- Candidate JSON for stripe-audit.mjs (ids + status only — no PII)
select json_agg(json_build_object(
  'user_id', u.id,
  'stripe_customer_id', u.stripe_customer_id,
  'db_status', u.subscription_status,
  'couple_invitee', u.couple_invitee
))
from public.users u
where u.stripe_customer_id is not null
  and u.subscription_status in ('free', 'cancelled');

rollback;
