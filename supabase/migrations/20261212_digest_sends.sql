-- R-30 (AP-22, Blueprint §13.1): explicit OPT-IN for the monthly digest +
-- digest_sends ledger (plan: never send twice for a period).
--
-- AP-22 (DECIDED 2026-12-05): opt-in explicit (default OFF), audience widened
-- to ALL paid statuses (cron filters with isPaidStatus from R-06), schedule
-- 0 8 1 * * UTC = 16:00 MYT (vercel.json — already correct).
--
-- 1. Consent: the field was opt-out default ON (V-13) — no active opt-in
--    ever existed, so EVERY row flips to opted-out. Users re-enable via the
--    dashboard toggle (DigestSettings — visible to all paid statuses).
-- 2. digest_sends: one row per (user, period); the cron claims it BEFORE
--    sending (UNIQUE) and records sent|failed|skipped + attempts +
--    last_error. Service-role only: RLS enabled with no client policies
--    (rls_matrix_digest_sends.test.sql asserts default deny).
--    digest_last_sent becomes unused for idempotency (column kept).
--
-- Rollback (app code first): set the default back to false, drop the table;
-- the opt-in flip is behavioural — restore individual users' state from a
-- backup if needed.

alter table public.users
  alter column digest_opted_out set default true;

update public.users
set digest_opted_out = true;

create table if not exists public.digest_sends (
  user_id    uuid not null references public.users(id) on delete cascade,
  period     text not null check (period ~ '^\d{4}-\d{2}$'),
  status     text not null default 'sent' check (status in ('sent', 'failed', 'skipped')),
  attempts   int  not null default 1 check (attempts >= 0),
  last_error text,
  sent_at    timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, period)
);

alter table public.digest_sends enable row level security;

comment on table public.digest_sends is
  'R-30: digest send ledger — one row per user per period (idempotent claim; never sends twice). Written by the cron via the service role only; clients are default-deny (RLS matrix file).';