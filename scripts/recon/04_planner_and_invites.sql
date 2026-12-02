-- R-05 / V-09 + R-15 inputs — planner rows and invite codes.
-- READ ONLY. Run in Supabase SQL editor (production).

begin transaction read only;

-- V-09: any debt already associated with a planner client (feeds R-13).
select
  count(*) as planner_client_debts_total,
  count(distinct client_id) as distinct_clients_touched,
  count(distinct user_id) as distinct_owners_on_client_debts
from public.debts
where client_id is not null;

-- Breakdown by owner (are client debts owned by planner user_id or client?)
select
  d.user_id,
  count(*) as debt_count,
  count(d.client_id) as with_client_id
from public.debts d
where d.client_id is not null
group by d.user_id
order by debt_count desc;

-- Clients table size (planner module reach)
select
  (select count(*) from public.clients) as clients_total,
  (select count(distinct planner_id) from public.clients) as distinct_planners;

-- R-15: outstanding invite codes (plaintext today — count only)
select
  count(*) filter (where couple_invite_code is not null) as outstanding_invite_codes,
  count(*) filter (where couple_invite_code is not null and partner_id is not null)
    as codes_on_already_linked_users,
  count(*) filter (where couple_invitee) as couple_invitee_flag_total
from public.users;

-- Which users still have a code AND are linked (inconsistent state)
select
  u.id as user_id,
  u.couple_invite_code is not null as has_code,
  u.partner_id is not null as linked,
  u.subscription_status as db_status
from public.users u
where u.couple_invite_code is not null
  and u.partner_id is not null;

rollback;
