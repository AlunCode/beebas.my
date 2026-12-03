-- R-10 (H3 / AP-07): Couple Mode must not overwrite a paid entitlement.
-- Start from 20260813_couple_link_rpc.sql bodies (V-04); guards unchanged.
--
-- AP-07 (DECIDED 2026-12-02):
--   (1) link_couple NEVER overwrites a paid status — grant 'pro' +
--       couple_invitee = true only when the invitee is 'free' or 'cancelled';
--       pro / pro_lifetime / planner_* → status untouched, flag = false.
--   (2) webhook clears couple_invitee on any paid event (route.ts) so a
--       purchase after linking can never be revoked by unlink.
--   (3) NO kill-switch (declined) — Couple Mode stays live (D-08).
--   (4) NO data repairs — R-05 recon found 0 H3 victims.
-- unlink_couple: revert to 'free' only when couple_invitee = true (the grant)
-- AND status is still the granted 'pro' (belt-and-suspenders vs a webhook
-- that failed to clear the flag); otherwise leave status untouched. Always
-- clear couple_invitee + partner_id for both members.
--
-- Known interim limitation (documented per plan): the couple GRANT itself is
-- still just a status overwrite — the durable fix is R-34 (entitlements
-- table with source = couple_grant). This migration only stops it from
-- destroying PURCHASED entitlements.
--
-- Rollback: re-create both bodies from 20260813_couple_link_rpc.sql.

create or replace function public.link_couple(inviter_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  current_id uuid := auth.uid();
  inviter_email text;
  inviter_linked uuid;
  self_linked uuid;
  invitee_status subscription_status;
begin
  if current_id is null then
    raise exception 'Not authenticated';
  end if;

  if current_id = inviter_id then
    raise exception 'You cannot accept your own invite';
  end if;

  select email, partner_id
    into inviter_email, inviter_linked
    from public.users
    where id = inviter_id;

  if not found then
    raise exception 'Invalid or expired invite link';
  end if;

  select partner_id, subscription_status
    into self_linked, invitee_status
    from public.users
    where id = current_id;

  if self_linked is not null then
    raise exception 'You are already linked with a partner';
  end if;

  if inviter_linked is not null then
    raise exception 'This person is already linked with a partner';
  end if;

  if invitee_status in ('free', 'cancelled') then
    -- Grant free Pro (the couple benefit) and remember who received it.
    update public.users
      set partner_id = inviter_id,
          couple_invite_code = null,
          subscription_status = 'pro',
          couple_invitee = true
      where id = current_id;
  else
    -- AP-07 (1): invitee already has a paid status — link only, never
    -- touch subscription_status, and do NOT flag them as grant recipients.
    update public.users
      set partner_id = inviter_id,
          couple_invite_code = null,
          couple_invitee = false
      where id = current_id;
  end if;

  update public.users
    set partner_id = current_id,
        couple_invite_code = null,
        couple_invitee = false
    where id = inviter_id;

  return inviter_email;
end;
$$;

grant execute on function public.link_couple(uuid) to authenticated;

create or replace function public.unlink_couple()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  current_id uuid := auth.uid();
  current_partner uuid;
  invitee_id uuid;
begin
  if current_id is null then
    raise exception 'Not authenticated';
  end if;

  select partner_id into current_partner
    from public.users
    where id = current_id;

  if current_partner is null then
    raise exception 'You are not in couple mode';
  end if;

  -- Find the grant recipient among the two (flag must be read BEFORE clearing).
  select id into invitee_id
    from public.users
    where id in (current_id, current_partner)
      and couple_invitee = true
    limit 1;

  -- Unlink both members and clear the grant flags (always).
  update public.users
    set partner_id = null,
        couple_invitee = false
    where id in (current_id, current_partner);

  -- Revert ONLY the grant: flag was true (above) and status is still the
  -- granted 'pro'. A purchase changes status (and the webhook clears the
  -- flag — AP-07 (2)), so a paid invitee is never downgraded here.
  if invitee_id is not null then
    update public.users
      set subscription_status = 'free'
      where id = invitee_id
        and subscription_status = 'pro';
  end if;
end;
$$;

grant execute on function public.unlink_couple() to authenticated;
