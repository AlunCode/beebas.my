-- R-16 (H9 / D-14 / owner 2026-12-04): sharing audit trail + scope.
--
-- 1. sharing_audit_events: who did what to the shared plan. RLS allows the
--    actor or subject to SELECT; there are NO insert/update/delete policies
--    — rows are written only inside the SECURITY DEFINER couple RPCs below
--    (plan: no direct writes). metadata jsonb carries only small flags
--    ({"bound":bool}/{"reason":...}) — never tokens, balances, debt names
--    or emails (Blueprint §11.3; asserted by pgTAP T5).
--    invite_expired is reserved for a future lazy/retention writer: expiry
--    is passive and an in-band write inside the failing redeem would be
--    rolled back with the raised error, so nothing writes it yet.
-- 2. Scope (owner decision 2026-12-04): partners now share payments and
--    milestones too (previously debts only — Gap §1.3 inconsistency). The
--    policies mirror the proven "Users and partners can view debts" pattern
--    from 20260425010000_couple_mode.sql.
-- 3. Every invite/accept/revoke/unlink action leaves an audit row.
--
-- Rollback: drop this table + function, drop the two partner policies,
-- and restore the replaced RPC bodies from 20261208 / 20261204.

create table if not exists public.sharing_audit_events (
  id uuid primary key default gen_random_uuid(),
  event_type text not null check (event_type in (
    'invite_created',
    'invite_accepted',
    'invite_revoked',
    'invite_expired',
    'unlinked'
  )),
  actor_id uuid not null references public.users(id) on delete cascade,
  subject_id uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb
);

alter table public.sharing_audit_events enable row level security;

create policy "sharing_audit: actor or subject can select"
  on public.sharing_audit_events
  for select using (auth.uid() = actor_id or auth.uid() = subject_id);

create index if not exists idx_sharing_audit_actor
  on public.sharing_audit_events (actor_id, created_at desc);
create index if not exists idx_sharing_audit_subject
  on public.sharing_audit_events (subject_id);

-- ── create_couple_invite: audit invite_created (+ invite_revoked when a
--    previous pending invite is superseded — one active per inviter) ──────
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
  v_superseded integer;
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
  get diagnostics v_superseded = row_count;

  if v_superseded > 0 then
    insert into public.sharing_audit_events (event_type, actor_id, metadata)
    values ('invite_revoked', p_inviter, '{"reason":"superseded"}'::jsonb);
  end if;

  insert into public.couple_invites
    (inviter_id, token_hash, invitee_email_hash, expires_at)
  values
    (p_inviter, p_token_hash, p_invitee_email_hash, now() + interval '7 days')
  returning id into v_id;

  insert into public.sharing_audit_events (event_type, actor_id, metadata)
  values (
    'invite_created',
    p_inviter,
    jsonb_build_object('bound', p_invitee_email_hash is not null)
  );

  return v_id;
end;
$$;

-- ── link_couple (token): audit invite_accepted on success ───────────────
-- Body otherwise identical to the R-15 version (generic errors, FOR UPDATE,
-- R-10/AP-07 grant rules) — replaced here, not edited in place.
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

  select * into v_invite
    from public.couple_invites
    where token_hash = p_token_hash
    for update;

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

  insert into public.sharing_audit_events (event_type, actor_id, subject_id)
  values ('invite_accepted', v_me.id, v_invite.inviter_id);

  return v_inviter.email;
end;
$$;

-- ── unlink_couple: audit unlinked ────────────────────────────────────────
-- Body otherwise identical to the R-10 version (20261204) — replaced here.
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

  select id into invitee_id
    from public.users
    where id in (current_id, current_partner)
      and couple_invitee = true
    limit 1;

  update public.users
    set partner_id = null,
        couple_invitee = false
    where id in (current_id, current_partner);

  if invitee_id is not null then
    update public.users
      set subscription_status = 'free'
      where id = invitee_id
        and subscription_status = 'pro';
  end if;

  insert into public.sharing_audit_events (event_type, actor_id, subject_id)
  values ('unlinked', current_id, current_partner);
end;
$$;

-- ── revoke_couple_invite: owner revokes their pending invite (BP §8.1) ───
create or replace function public.revoke_couple_invite()
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  update public.couple_invites
     set revoked_at = now()
   where inviter_id = auth.uid()
     and consumed_at is null
     and revoked_at is null
     and expires_at > now();
  get diagnostics v_count = row_count;

  if v_count > 0 then
    insert into public.sharing_audit_events (event_type, actor_id, metadata)
    values ('invite_revoked', auth.uid(), '{"reason":"manual"}'::jsonb);
    return true;
  end if;
  return false;
end;
$$;

revoke execute on function public.revoke_couple_invite() from public, anon;
grant execute on function public.revoke_couple_invite() to authenticated;

-- ── Sharing scope (owner 2026-12-04): partners see payments + milestones ─
-- Mirrors "Users and partners can view debts" from 20260425010000.
create policy "Users and partners can view payments" on public.payments
  for select using (
    user_id = auth.uid()
    or user_id in (
      select partner_id from public.users
      where id = auth.uid() and partner_id is not null
    )
  );

create policy "Users and partners can view milestones" on public.milestones
  for select using (
    user_id = auth.uid()
    or user_id in (
      select partner_id from public.users
      where id = auth.uid() and partner_id is not null
    )
  );