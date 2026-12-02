-- Block sending a couple invite to an email that already belongs to a linked
-- user. Prevents the "invite sent, then recipient blocked" experience and a
-- wasted invite code/email.
--
-- SECURITY DEFINER so any authenticated user can check an email, because RLS on
-- `users` only lets a user read their own row (or their partner's). It must NOT
-- reveal anything beyond the linked/not-linked boolean (never the partner id or
-- email). The `search_path` is pinned to avoid search-path hijacking.
--
-- NOTE: this intentionally reveals whether a given email is a registered user
-- who is currently in couple mode. That is the feature (the sender learns the
-- recipient is taken) - but it is a new email-enumeration surface for
-- authenticated callers, so we revoke PUBLIC execute and only allow
-- `authenticated`.

create or replace function public.couple_invite_blocked_for_email(target_email text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.users
    where email = lower(btrim(target_email))
      and partner_id is not null
  );
$$;

-- Least privilege: deny anonymous role, only allow authenticated users.
revoke execute on function public.couple_invite_blocked_for_email(text) from public;
grant execute on function public.couple_invite_blocked_for_email(text) to authenticated;