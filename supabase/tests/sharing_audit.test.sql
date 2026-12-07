-- R-16 (H9 / D-14): sharing audit trail + sharing scope (payments and
-- milestones now partner-readable — owner decision 2026-12-04).
-- Plan §11 R-16 cases 1–6 (T1–T6) + partner-scope asserts (P1–P3).
-- Docker start → run → stop per docs/testing/db-tests.md RAM rule.

begin;

select plan(13);

select tests.clear_auth();

-- ── Actors ───────────────────────────────────────────────────────────────
select tests.create_user('r16-inv-a@example.com')  as inv_a  \gset
select tests.create_user('r16-inv-e@example.com')  as inv_e  \gset
select tests.create_user('r16-inv-b@example.com')  as inv_b  \gset
select tests.create_user('r16-x@example.com')      as x_user \gset
select tests.create_user('r16-inv-p@example.com')  as inv_p  \gset
select tests.create_user('r16-inv-q@example.com')  as inv_q  \gset

-- Permanent couple for the partner-scope asserts (superuser link).
update public.users set partner_id = :'inv_q' where id = :'inv_p';
update public.users set partner_id = :'inv_p' where id = :'inv_q';
insert into public.debts (user_id, name, balance, interest_rate, minimum_payment)
  values (:'inv_q', 'R16 debt', 100, 1, 10);
insert into public.payments (debt_id, user_id, amount, payment_date)
  select id, :'inv_q', 50, now() from public.debts where user_id = :'inv_q';
insert into public.milestones (user_id, type) values (:'inv_q', 'streak_3_months');

-- ── T1: create → accept → unlink leaves three events with right actors ──
select tests.authenticate_as(:'inv_a');
select public.create_couple_invite(:'inv_a', '\x2101'::bytea);
select tests.clear_auth();

select tests.authenticate_as(:'inv_e');
select public.link_couple('\x2101'::bytea, '\x0000'::bytea);
select public.unlink_couple();
select tests.clear_auth();

select is(
  (select count(*) from public.sharing_audit_events
    where actor_id in (:'inv_a', :'inv_e')
       or subject_id in (:'inv_a', :'inv_e')),
  3::bigint,
  'T1a: create → accept → unlink leaves exactly three events'
);
select ok(
  exists (
    select 1 from public.sharing_audit_events
     where event_type = 'invite_created'
       and actor_id = :'inv_a' and subject_id is null
  ),
  'T1b: invite_created authored by the inviter'
);
select ok(
  exists (
    select 1 from public.sharing_audit_events
     where event_type = 'invite_accepted'
       and actor_id = :'inv_e' and subject_id = :'inv_a'
  ),
  'T1c: invite_accepted authored by the invitee, subject = inviter'
);
select ok(
  exists (
    select 1 from public.sharing_audit_events
     where event_type = 'unlinked'
       and actor_id = :'inv_e' and subject_id = :'inv_a'
  ),
  'T1d: unlinked authored by the caller, subject = partner'
);

-- ── T6: audit rows survive unlink and stay readable by the actor ─────────
select tests.authenticate_as(:'inv_e');
select is(
  (select count(*) from public.sharing_audit_events
    where event_type = 'unlinked'),
  1::bigint,
  'T6: unlinked row survives the unlink and is readable by its actor'
);
select tests.clear_auth();

-- ── T2: revoking a pending invite produces invite_revoked ────────────────
select tests.authenticate_as(:'inv_b');
select public.create_couple_invite(:'inv_b', '\x2202'::bytea);
select is(
  public.revoke_couple_invite(),
  true,
  'T2a: revoke returns true while an invite is pending'
);
select tests.clear_auth();

select ok(
  exists (
    select 1 from public.sharing_audit_events
     where event_type = 'invite_revoked'
       and actor_id = :'inv_b'
       and metadata = '{"reason":"manual"}'::jsonb
  ),
  'T2b: manual revoke writes an invite_revoked audit row'
);

-- ── T3: an unrelated user reads nothing (RLS) ────────────────────────────
select tests.authenticate_as(:'x_user');
select is(
  (select count(*) from public.sharing_audit_events),
  0::bigint,
  'T3: user X (neither actor nor subject) sees no audit events'
);

-- ── T4: direct INSERT denied (RPC-only writes) ──────────────────────────
select throws_ok(
  format(
    'insert into public.sharing_audit_events (event_type, actor_id)'
    || ' values (%L, %L)',
    'unlinked', :'x_user'),
  '42501',
  null,
  'T4: authenticated direct INSERT into sharing_audit_events denied'
);
select tests.clear_auth();

-- ── T5: metadata carries only approved keys ──────────────────────────────
select is(
  (select count(*) from public.sharing_audit_events
    where metadata - 'reason' - 'bound' <> '{}'::jsonb),
  0::bigint,
  'T5: metadata holds only approved keys (no tokens/balances/emails)'
);

-- ── P1–P3: sharing scope — partners read payments + milestones ───────────
select tests.authenticate_as(:'inv_p');
select is(
  (select count(*) from public.payments where user_id = :'inv_q'),
  1::bigint,
  'P1: partner can SELECT the other''s payments'
);
select is(
  (select count(*) from public.milestones where user_id = :'inv_q'),
  1::bigint,
  'P2: partner can SELECT the other''s milestones'
);
select tests.clear_auth();

select tests.authenticate_as(:'x_user');
select is(
  (select count(*) from public.payments),
  0::bigint,
  'P3: non-partner still sees no payments'
);
select tests.clear_auth();

select * from finish();

rollback;