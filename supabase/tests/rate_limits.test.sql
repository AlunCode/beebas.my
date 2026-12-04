-- R-17 (AP-13): rate_limits counter RPC — under/at limit, window rollover,
-- key independence, least-privilege EXECUTE. Concurrency exactness comes from
-- the single-statement upsert (documented in the migration header).
-- Docker start → run → stop per docs/testing/db-tests.md RAM rule.

begin;

select plan(13);

select tests.clear_auth();

-- ── Schema posture ───────────────────────────────────────────────────────
select ok(
  to_regclass('public.rate_limits') is not null,
  'T1: rate_limits table exists'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.rate_limits'::regclass),
  'T2: RLS enabled on rate_limits'
);
select is(
  (select count(*) from pg_policies
    where schemaname = 'public' and tablename = 'rate_limits'),
  0::bigint,
  'T3: zero policies — service-role only by design'
);

-- ── Counter semantics (limit 3, window 60s) ──────────────────────────────
select is(
  (select allowed from public.rate_limit_hit('rl-a', 3, 60)),
  true,
  'T4: first hit under limit → allowed'
);
select is(
  (select allowed from public.rate_limit_hit('rl-a', 3, 60)),
  true,
  'T5: second hit under limit → allowed'
);
select is(
  (select allowed from public.rate_limit_hit('rl-a', 3, 60)),
  true,
  'T6: third hit exactly at limit → allowed'
);
select is(
  (select allowed from public.rate_limit_hit('rl-a', 3, 60)),
  false,
  'T7a: fourth hit over limit → blocked'
);
select ok(
  (select retry_after_sec from public.rate_limit_hit('rl-a', 3, 60)) > 0,
  'T7b: blocked hit reports a positive retry_after_sec'
);

-- ── Window rollover: expire the row, next hit starts a fresh window ──────
update public.rate_limits
   set expires_at = now() - interval '1 second'
 where key = 'rl-a';
select is(
  (select allowed from public.rate_limit_hit('rl-a', 3, 60)),
  true,
  'T8: expired window resets → allowed again'
);

-- ── Separate keys are independent ────────────────────────────────────────
select is(
  (select allowed from public.rate_limit_hit('rl-b', 3, 60)),
  true,
  'T9: fresh key unaffected by a blocked neighbour'
);

-- ── Least privilege ──────────────────────────────────────────────────────
select tests.create_user('r17-limited@example.com') as uid \gset
select tests.authenticate_as(:'uid');
select throws_ok(
  'select allowed from public.rate_limit_hit(''rl-c'', 5, 60)',
  '42501',
  null,
  'T10: authenticated EXECUTE denied (service_role only)'
);
select tests.clear_auth();

set local role service_role;
select is(
  (select allowed from public.rate_limit_hit('rl-svc', 5, 60)),
  true,
  'T11: service_role EXECUTE works'
);
select tests.clear_auth();

select is(
  (select count(*) from public.rate_limits where key like 'rl-%'),
  3::bigint,
  'T12: one row per executed key (rl-a, rl-b, rl-svc; rl-c never created)'
);

select * from finish();

rollback;