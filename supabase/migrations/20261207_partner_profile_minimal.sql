-- R-14 (Gap §1.3 / AP-11): narrow partner access to the users row.
-- Drop the partner SELECT policy (created 20260813, recursion-fixed 20260814 —
-- those files are NOT edited, the policy is dropped here) and expose only the
-- AP-11 field set through a SECURITY DEFINER RPC.
--
-- AP-11 (DECIDED 2026-12-04): display name + email only. The users table has
-- no separate name column, so the approved set is id + email (email doubles
-- as the display name in the couple UI).
-- No longer partner-readable: stripe_customer_id, couple_invite_code,
-- couple_invitee, digest_opted_out, digest_last_sent, role,
-- subscription_status, partner_id, created_at, updated_at.
-- The debts partner SELECT policy is untouched (R-16 decides its scope).
--
-- Rollback (only if the owner requests): recreate "users: read partner" from
-- 20260814_fix_users_read_partner_policy.sql L26-29 and drop this function.

drop policy if exists "users: read partner" on public.users;

create or replace function public.get_partner_profile()
returns table (id uuid, email text)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, p.email
  from public.users me
  join public.users p on p.id = me.partner_id
  where me.id = auth.uid()
    and p.partner_id = me.id
$$;

-- Least privilege: authenticated callers only — anon/public must not probe
-- partner profiles (default EXECUTE-to-PUBLIC is revoked).
revoke execute on function public.get_partner_profile() from public, anon;
grant execute on function public.get_partner_profile() to authenticated;