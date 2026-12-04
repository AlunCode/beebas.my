-- R-15 (H8 / AP-12): couple_invites — hashed, expiring, single-use tokens.
--
-- AP-12 (DECIDED 2026-12-04): 7-day expiry; ≥128-bit token (32 bytes,
-- CSPRNG, URL-safe base64, generated server-side, shown/sent once); one
-- active invite per inviter; ALL legacy 8-char plaintext codes invalidated
-- below at cut-over. Owner also decided (2026-12-04): invites sent by email
-- are BOUND to the recipient (invitee_email_hash); copy-link invites have
-- no recipient email and stay unbound (the inviter shares them directly).
--
-- Hashing happens in the app (lib/security/invite-token.ts, Node crypto) —
-- this repo has no pgcrypto, and the DB only ever stores bytea digests
-- (sha256 of the token; sha256 of the normalised invitee email).
-- Legacy read path (lookup_inviter / link_couple(uuid)) stays in the app as
-- a safety net and dies with the contract migration
-- 2027xxxx_drop_legacy_invite_code.sql (separate approval).
--
-- Rollback: drop this table + the three functions + the view, restore
-- couple_invite_code values from backup (they are nulled below).

create table if not exists public.couple_invites (
  id uuid primary key default gen_random_uuid(),
  inviter_id uuid not null references public.users(id) on delete cascade,
  token_hash bytea not null unique,
  invitee_email_hash bytea,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  consumed_at timestamptz,
  consumed_by uuid references public.users(id),
  revoked_at timestamptz
);

alter table public.couple_invites enable row level security;

create index if not exists idx_couple_invites_inviter
  on public.couple_invites (inviter_id);

-- Inviter may read own invites (never the hash) through the view below.
-- No INSERT/UPDATE/DELETE policies: direct writes are denied; only the
-- SECURITY DEFINER RPCs write (they bypass RLS).
create policy "couple_invites: inviter can select own" on public.couple_invites
  for select using (auth.uid() = inviter_id);

-- Plan: inviter SELECT own rows WITHOUT token_hash, via a view.
create or replace view public.couple_invites_public
with (security_invoker = true) as
select id, inviter_id, created_at, expires_at, consumed_at, consumed_by, revoked_at
from public.couple_invites;

grant select on public.couple_invites_public to authenticated;

-- ── create_couple_invite ────────────────────────────────────────────────
-- One active invite per inviter: creating a new one revokes the previous
-- unconsumed invite (AP-12 / plan test 10). Returns the new row id; the
-- plaintext token exists only in the app response.
create or replace function public.create_couple_invite(
  p_inviter uuid,
  p_token_hash bytea,
  p_invitee_email_hash bytea default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if auth.uid() is null or auth.uid() <> p_inviter then
    raise exception 'Not authenticated';
  end if;

  update public.couple_invites
     set revoked_at = now()
   where inviter_id = p_inviter
     and consumed_at is null
     and revoked_at is null
     and expires_at > now();

  insert into public.couple_invites
    (inviter_id, token_hash, invitee_email_hash, expires_at)
  values
    (p_inviter, p_token_hash, p_invitee_email_hash, now() + interval '7 days')
  returning id into v_id;

  return v_id;
end;
$$;

revoke execute on function public.create_couple_invite(uuid, bytea, bytea)
  from public, anon;
grant execute on function public.create_couple_invite(uuid, bytea, bytea)
  to authenticated;

-- ── lookup_inviter_by_token ─────────────────────────────────────────────
-- Minimal inviter display data (id + email). Identical empty response for
-- invalid / expired / consumed / revoked / wrong-recipient — no oracle
-- (plan tests 4, 5, 6 + the email binding). The caller passes their own
-- email hash (computed server-side from their session) so no pgcrypto is
-- needed to verify the binding.
create or replace function public.lookup_inviter_by_token(
  p_token_hash bytea,
  p_caller_email_hash bytea
)
returns table (id uuid, email text)
language sql
stable
security definer
set search_path = public
as $$
  select u.id, u.email
  from public.couple_invites ci
  join public.users u on u.id = ci.inviter_id
  join public.users me on me.id = auth.uid()
  where ci.token_hash = p_token_hash
    and ci.expires_at > now()
    and ci.consumed_at is null
    and ci.revoked_at is null
    and (
      ci.invitee_email_hash is null
      or ci.invitee_email_hash = p_caller_email_hash
    );
$$;

revoke execute on function public.lookup_inviter_by_token(bytea, bytea)
  from public, anon;
grant execute on function public.lookup_inviter_by_token(bytea, bytea)
  to authenticated;

-- ── link_couple (token overload) ────────────────────────────────────────
-- Atomic redemption (plan test 7): SELECT … FOR UPDATE on the invite row
-- serialises concurrent redeemers — exactly one wins. Every failure mode
-- (invalid / expired / consumed / revoked / wrong recipient) raises the
-- SAME generic message as the legacy path — no oracle (tests 4, 5, 6).
-- Entitlement grant follows R-10 / AP-07: only free/cancelled invitees are
-- granted 'pro'; paid/planner statuses are never overwritten.
-- Overloads the legacy link_couple(inviter_id uuid) — PostgREST resolves by
-- argument names, so both paths coexist during cut-over.
create or replace function public.link_couple(
  p_token_hash bytea,
  p_caller_email_hash bytea
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me record;
  v_invite record;
  v_inviter record;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  select * into v_me from public.users where id = auth.uid();

  -- Lock the invite: concurrent redemptions serialise here (plan test 7).
  select * into v_invite
    from public.couple_invites
    where token_hash = p_token_hash
    for update;

  -- One generic error for every failure mode (no oracle).
  if not found
     or v_invite.expires_at <= now()
     or v_invite.consumed_at is not null
     or v_invite.revoked_at is not null
     or (
       v_invite.invitee_email_hash is not null
       and (p_caller_email_hash is null
            or v_invite.invitee_email_hash <> p_caller_email_hash)
     )
  then
    raise exception 'Invalid or expired invite link';
  end if;

  if v_me.id = v_invite.inviter_id then
    raise exception 'You cannot accept your own invite';
  end if;
  if v_me.partner_id is not null then
    raise exception 'You are already linked with a partner';
  end if;

  select * into v_inviter
    from public.users where id = v_invite.inviter_id for update;

  if v_inviter.partner_id is not null then
    raise exception 'This person is already linked with a partner';
  end if;

  -- R-10 / AP-07: grant 'pro' + flag only to free/cancelled invitees;
  -- paid/planner statuses are linked but never overwritten.
  if v_me.subscription_status in ('free', 'cancelled') then
    update public.users
      set partner_id = v_invite.inviter_id,
          couple_invite_code = null,
          subscription_status = 'pro',
          couple_invitee = true
      where id = v_me.id;
  else
    update public.users
      set partner_id = v_invite.inviter_id,
          couple_invite_code = null,
          couple_invitee = false
      where id = v_me.id;
  end if;

  update public.users
    set partner_id = v_me.id,
        couple_invite_code = null,
        couple_invitee = false
    where id = v_invite.inviter_id;

  update public.couple_invites
    set consumed_at = now(), consumed_by = v_me.id
    where id = v_invite.id;

  return v_inviter.email;
end;
$$;

revoke execute on function public.link_couple(bytea, bytea) from public, anon;
grant execute on function public.link_couple(bytea, bytea) to authenticated;

-- ── AP-12 cut-over: invalidate every legacy plaintext invite code ────────
-- Pending 8-char invites die now (documented impact in AP-12: users must
-- re-send). The legacy READ path stays in the app as a safety net until the
-- contract migration drops users.couple_invite_code entirely.
update public.users
   set couple_invite_code = null
 where couple_invite_code is not null;