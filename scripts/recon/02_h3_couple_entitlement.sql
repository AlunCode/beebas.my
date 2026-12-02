-- R-05 / H3 — Couple Mode entitlement overwrite candidates.
-- READ ONLY. Run in Supabase SQL editor (production).

begin transaction read only;

-- Primary H3 risk: invitee flag still set AND has a Stripe customer id —
-- they may have had a purchase overwritten by link_couple().
select
  u.id as user_id,
  u.stripe_customer_id,
  u.subscription_status as db_status,
  u.couple_invitee,
  u.partner_id is not null as currently_linked
from public.users u
where u.couple_invitee = true
  and u.stripe_customer_id is not null
order by u.created_at;

-- Secondary: invitees now on 'free' (possibly reverted by unlink_couple
-- even though they had paid before). Stripe audit will confirm purchases.
select
  u.id as user_id,
  u.stripe_customer_id,
  u.subscription_status as db_status,
  u.couple_invitee,
  u.partner_id is not null as currently_linked
from public.users u
where u.couple_invitee = true
  and u.subscription_status = 'free'
order by u.created_at;

select
  count(*) filter (where couple_invitee and stripe_customer_id is not null)
    as h3_invitee_with_stripe_customer,
  count(*) filter (where couple_invitee and subscription_status = 'free')
    as h3_invitee_now_free,
  count(*) filter (where couple_invitee)
    as couple_invitee_total,
  count(*) filter (where partner_id is not null)
    as currently_linked_pairs
from public.users;

-- JSON for stripe-audit.mjs: all invitees that have (or had) a Stripe customer
select json_agg(json_build_object(
  'user_id', u.id,
  'stripe_customer_id', u.stripe_customer_id,
  'db_status', u.subscription_status,
  'couple_invitee', u.couple_invitee
))
from public.users u
where u.couple_invitee = true
  and u.stripe_customer_id is not null;

rollback;
