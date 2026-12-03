-- R-10 (H3 / AP-07): Couple Mode must not overwrite a paid entitlement.
-- Plan §11 R-10 cases 1–9 (case 10 kill-switch DECLINED by AP-07).
-- Webhook-side flag clearing is vitest-covered (clearsCoupleFlag); these
-- tests exercise the DB semantics of link/unlink + the resulting DB state
-- the webhook write produces.
-- Docker start → run → stop per docs/testing/db-tests.md RAM rule.

begin;

select plan(37);

select tests.clear_auth();

-- ── Users ─────────────────────────────────────────────────────────────────
select tests.create_user('r10-inv1@example.com')  as inv1   \gset
select tests.create_user('r10-e1@example.com')    as e1     \gset
select tests.create_user('r10-inv2@example.com')  as inv2   \gset
select tests.create_user('r10-e2@example.com')    as e2     \gset
select tests.create_user('r10-inv3@example.com')  as inv3   \gset
select tests.create_user('r10-e3@example.com')    as e3     \gset
select tests.create_user('r10-inv4@example.com')  as inv4   \gset
select tests.create_user('r10-e4@example.com')    as e4     \gset
select tests.create_user('r10-inv5@example.com')  as inv5   \gset
select tests.create_user('r10-e5@example.com')    as e5     \gset
select tests.create_user('r10-inv6@example.com')  as inv6   \gset
select tests.create_user('r10-e6@example.com')    as e6     \gset
select tests.create_user('r10-inv8a@example.com') as inv8a  \gset
select tests.create_user('r10-e8a@example.com')   as e8a    \gset
select tests.create_user('r10-inv8b@example.com') as inv8b  \gset
select tests.create_user('r10-e8b@example.com')   as e8b    \gset
select tests.create_user('r10-third@example.com') as third  \gset

-- Statuses (superuser; webhook/link normally own these)
update public.users set subscription_status = 'pro'            where id = :'inv1';
update public.users set subscription_status = 'cancelled'      where id = :'e2';
update public.users set subscription_status = 'pro_lifetime'   where id = :'e3';
update public.users set subscription_status = 'pro'            where id = :'e4';

-- ── A0: inviter status before link (case 7 baseline) ──────────────────────
select is(
  (select subscription_status::text from public.users where id = :'inv1'),
  'pro',
  'A0: inviter is pro before link (case 7 baseline)'
);

-- ══ Case 1 + 7: free invitee grants pro; inviter status untouched ════════
select tests.authenticate_as(:'e1');
select public.link_couple(:'inv1');
select tests.clear_auth();

select is(
  (select subscription_status::text from public.users where id = :'e1'),
  'pro',
  'A1: free invitee linked → pro (case 1)'
);
select is(
  (select couple_invitee from public.users where id = :'e1'),
  true,
  'A2: free invitee flagged as grant recipient (case 1)'
);
select is(
  (select subscription_status::text from public.users where id = :'inv1'),
  'pro',
  'A3: inviter status unchanged after link (case 7)'
);

select tests.authenticate_as(:'e1');
select public.unlink_couple();
select tests.clear_auth();

select is(
  (select subscription_status::text from public.users where id = :'e1'),
  'free',
  'A4: grant reverted → free on unlink (case 1)'
);
select is(
  (select couple_invitee from public.users where id = :'e1'),
  false,
  'A5: grant flag cleared on unlink (case 1)'
);
select is(
  (select subscription_status::text from public.users where id = :'inv1'),
  'pro',
  'A6: inviter status unchanged after unlink (case 7)'
);

-- ══ Case 2: cancelled invitee gets grant, reverts to free ═════════════════
select tests.authenticate_as(:'e2');
select public.link_couple(:'inv2');
select tests.clear_auth();

select is(
  (select subscription_status::text from public.users where id = :'e2'),
  'pro',
  'B1: cancelled invitee linked → pro grant (case 2)'
);
select is(
  (select couple_invitee from public.users where id = :'e2'),
  true,
  'B2: cancelled invitee flagged (case 2)'
);

select tests.authenticate_as(:'e2');
select public.unlink_couple();
select tests.clear_auth();

select is(
  (select subscription_status::text from public.users where id = :'e2'),
  'free',
  'B3: cancelled invitee grant reverted → free (case 2)'
);
select is(
  (select couple_invitee from public.users where id = :'e2'),
  false,
  'B4: cancelled invitee flag cleared (case 2)'
);

-- ══ Case 3: pro_lifetime invitee never touched ════════════════════════════
select tests.authenticate_as(:'e3');
select public.link_couple(:'inv3');
select tests.clear_auth();

select is(
  (select subscription_status::text from public.users where id = :'e3'),
  'pro_lifetime',
  'C1: pro_lifetime invitee linked → status unchanged (case 3)'
);
select is(
  (select couple_invitee from public.users where id = :'e3'),
  false,
  'C2: pro_lifetime invitee NOT flagged as grant recipient (case 3)'
);

select tests.authenticate_as(:'e3');
select public.unlink_couple();
select tests.clear_auth();

select is(
  (select subscription_status::text from public.users where id = :'e3'),
  'pro_lifetime',
  'C3: pro_lifetime survives unlink (case 3)'
);
select is(
  (select couple_invitee from public.users where id = :'e3'),
  false,
  'C4: flag still false after unlink (case 3)'
);

-- ══ Case 4: active paid pro invitee unchanged through link/unlink ═════════
select tests.authenticate_as(:'e4');
select public.link_couple(:'inv4');
select tests.clear_auth();

select is(
  (select subscription_status::text from public.users where id = :'e4'),
  'pro',
  'D1: paid pro invitee linked → status unchanged (case 4)'
);
select is(
  (select couple_invitee from public.users where id = :'e4'),
  false,
  'D2: paid pro invitee NOT flagged (case 4)'
);

select tests.authenticate_as(:'e4');
select public.unlink_couple();
select tests.clear_auth();

select is(
  (select subscription_status::text from public.users where id = :'e4'),
  'pro',
  'D3: paid pro survives unlink (case 4)'
);
select is(
  (select couple_invitee from public.users where id = :'e4'),
  false,
  'D4: flag false after unlink (case 4)'
);

-- ══ Case 5: grant, then lifetime purchase survives unlink ═════════════════
select tests.authenticate_as(:'e5');
select public.link_couple(:'inv5');
select tests.clear_auth();

select is(
  (select subscription_status::text from public.users where id = :'e5'),
  'pro',
  'E1: free invitee granted pro (case 5 setup)'
);
select is(
  (select couple_invitee from public.users where id = :'e5'),
  true,
  'E2: grant flag set (case 5 setup)'
);

-- Simulate the webhook write for checkout.session.completed (AP-07 (2)):
-- status upgraded to pro_lifetime AND couple-grant flag cleared together.
update public.users
  set subscription_status = 'pro_lifetime',
      couple_invitee = false
  where id = :'e5';

select is(
  (select subscription_status::text from public.users where id = :'e5'),
  'pro_lifetime',
  'E3: webhook write recorded lifetime purchase (case 5)'
);
select is(
  (select couple_invitee from public.users where id = :'e5'),
  false,
  'E4: webhook write cleared couple-grant flag (case 5)'
);

select tests.authenticate_as(:'e5');
select public.unlink_couple();
select tests.clear_auth();

select is(
  (select subscription_status::text from public.users where id = :'e5'),
  'pro_lifetime',
  'E5: lifetime purchase survives unlink (case 5)'
);

-- ══ Case 6: grant, then active subscription survives unlink ═══════════════
select tests.authenticate_as(:'e6');
select public.link_couple(:'inv6');
select tests.clear_auth();

select is(
  (select subscription_status::text from public.users where id = :'e6'),
  'pro',
  'F1: free invitee granted pro (case 6 setup)'
);
select is(
  (select couple_invitee from public.users where id = :'e6'),
  true,
  'F2: grant flag set (case 6 setup)'
);

-- Simulate the webhook write for subscription.active: status stays 'pro'
-- (already paid) but the couple-grant flag is cleared (clearsCoupleFlag).
update public.users
  set couple_invitee = false
  where id = :'e6';

select is(
  (select subscription_status::text from public.users where id = :'e6'),
  'pro',
  'F3: webhook write kept paid status (case 6)'
);
select is(
  (select couple_invitee from public.users where id = :'e6'),
  false,
  'F4: webhook write cleared couple-grant flag (case 6)'
);

select tests.authenticate_as(:'e6');
select public.unlink_couple();
select tests.clear_auth();

select is(
  (select subscription_status::text from public.users where id = :'e6'),
  'pro',
  'F5: paid status survives unlink (case 6)'
);

-- ══ Cases 8 + 9: either-side unlink identical; third user denied ══════════
-- (Case 7 covered by A0/A3/A6: inv1 status identical before/after link/unlink.)

select tests.authenticate_as(:'e8a');
select public.link_couple(:'inv8a');
select tests.clear_auth();

select is(
  (select subscription_status::text from public.users where id = :'e8a'),
  'pro',
  'G1: free invitee granted pro before either-side unlink (case 8 setup)'
);

select tests.authenticate_as(:'third');
select throws_ok(
  'select public.unlink_couple()',
  'P0001',
  'You are not in couple mode',
  'G2: third user cannot unlink someone else''s link (case 9)'
);
select tests.clear_auth();

select is(
  (select partner_id from public.users where id = :'e8a'),
  :'inv8a'::uuid,
  'G3: target couple still linked after third-party attempt (case 9)'
);

-- Invitee-side unlink
select tests.authenticate_as(:'e8a');
select public.unlink_couple();
select tests.clear_auth();

select is(
  (select subscription_status::text from public.users where id = :'e8a'),
  'free',
  'G4: invitee-side unlink → free (case 8)'
);
select is(
  (select couple_invitee from public.users where id = :'e8a'),
  false,
  'G5: invitee-side unlink clears flag (case 8)'
);

-- Inviter-side unlink (must give the invitee the identical result)
select tests.authenticate_as(:'e8b');
select public.link_couple(:'inv8b');
select tests.clear_auth();

select is(
  (select subscription_status::text from public.users where id = :'e8b'),
  'pro',
  'G6: free invitee granted pro before inviter-side unlink (case 8 setup)'
);

select tests.authenticate_as(:'inv8b');
select public.unlink_couple();
select tests.clear_auth();

select is(
  (select subscription_status::text from public.users where id = :'e8b'),
  'free',
  'G7: inviter-side unlink → free, identical to invitee-side (case 8)'
);
select is(
  (select couple_invitee from public.users where id = :'e8b'),
  false,
  'G8: inviter-side unlink clears flag, identical to invitee-side (case 8)'
);

-- Case 10 (COUPLE_MODE_ACCEPT_ENABLED kill-switch) DECLINED by AP-07.

select * from finish();

rollback;
