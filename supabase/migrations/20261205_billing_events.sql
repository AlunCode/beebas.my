-- R-11 (H10 / AP-08): billing_events — idempotent Stripe webhook event log.
-- Store no card / PII / debt data (Blueprint §11.3): only Stripe ids, event
-- type, state machine and email flag.
--
-- Handler flow (lib/billing/process-event.ts): claim via INSERT … ON CONFLICT
-- DO NOTHING → processed/ignored rows acknowledge duplicates with 200;
-- failed / stale received rows are reprocessed; exceptions mark failed and
-- return 5xx so Stripe retries. Email (AP-08): payment confirmation only from
-- the webhook, only when email_sent = false, then flipped to true.
--
-- RLS enabled with NO policies → default deny for anon/authenticated;
-- service_role (webhook) bypasses RLS. See billing_events.test.sql (R-11).
--
-- Retention (AP-08): purge_billing_events() deletes rows older than 90 days.
-- Invoke manually or from cron with the service-role key; nothing runs
-- automatically until an owner-approved cron exists.

create table if not exists public.billing_events (
  stripe_event_id text primary key,
  type text not null,
  livemode boolean not null default false,
  object_id text,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  status text not null default 'received'
    check (status in ('received', 'processed', 'failed', 'ignored')),
  error text,
  email_sent boolean not null default false
);

alter table public.billing_events enable row level security;
-- No policies on purpose: default deny for anon/authenticated (R-11 test 8).

create index if not exists idx_billing_events_received_at
  on public.billing_events (received_at);

-- AP-08 retention: delete rows older than the retention period (default 90 days).
create or replace function public.purge_billing_events(p_retention interval default '90 days')
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_deleted bigint;
begin
  delete from public.billing_events
  where received_at < now() - p_retention;
  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

-- Least privilege: webhook uses service_role (bypasses RLS and may execute);
-- human roles must not purge the audit log.
revoke execute on function public.purge_billing_events(interval) from public, anon, authenticated;
grant execute on function public.purge_billing_events(interval) to service_role;
