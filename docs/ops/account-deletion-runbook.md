# Account deletion runbook (R-27)

**Approval:** AP-21 (Option B — documented support process; an in-app
self-service button is a later design task). **SLA:** deletion requests are
completed within **30 days** of a verified request (privacy policy §6/§7).
**Legal review required before launch** (Blueprint §11.4).

## Preconditions

- `SUPABASE_URL` (or `NEXT_PUBLIC_SUPABASE_URL`) + `SUPABASE_SERVICE_ROLE_KEY`
- `STRIPE_SECRET_KEY` (recommended) — the script **refuses `--execute`**
  while the user still has an ACTIVE paid subscription.

## Steps (in order)

1. **Verify the requester controls the registered email** — reply to the
   address on the account (never act on a request from a different address).
2. **Offer the export first** — dashboard "Your data → Download JSON" (R-26);
   deletion is irreversible.
3. **Unlink Couple Mode** — the script does this automatically before
   deleting (clears both `partner_id`s, reverts a couple grant to `free`,
   and records the `unlinked` audit event per R-16). Note: audit rows
   *authored* by the deleted user are removed by the cascade; rows where
   they are only the subject survive with `subject_id` nulled.
4. **Cancel the Stripe subscription** — Stripe dashboard → customer →
   cancel. The script blocks `--execute` while an active subscription
   remains.
5. **Stripe customer / billing records** — retained for accounting
   (AP-21; owner/accountant input). Deleting the Supabase user does NOT
   touch Stripe; optionally delete the Stripe customer later once invoices
   are safe.
6. **Run the deletion script** (dry-run first):

   ```powershell
   node scripts/admin/delete-user.ts --email user@example.com --ticket OPS-123
   node scripts/admin/delete-user.ts --email user@example.com --ticket OPS-123 --execute
   ```

   - Dry-run prints per-table row counts and planned actions; changes nothing.
   - `--execute` deletes the auth user; `auth.users → public.users →
     debts / payments / milestones / clients` cascade, and the partner's
     `partner_id` is cleared (FK `SET NULL`, plus the script's explicit unlink).
   - Re-running with the same email is a **safe no-op**.
   - Refuses to run without `--ticket`; **one user per run** (no bulk mode).

7. **Confirm** — the script re-checks counts after deletion (all zero) and
   prints the completion line. Optional spot-check:
   `select count(*) from public.debts where user_id = '<id>';` → 0.
8. **Digest** — automatic (the user row is gone); no action needed.
9. **Log completion** — append to the ops log with **no personal data**:
   `[account-deleted] ticket=OPS-123 date=2026-12-04`
10. **Reply to the requester** confirming completion, within the 30-day SLA.

## Staging verification (plan R-27 test cases)

- [ ] `--dry-run` for a seeded user → lists exactly that user's row counts
- [ ] `--execute` → no rows remain in `users` / `debts` / `payments` / `milestones`
- [ ] Partner's account and data untouched; their `partner_id` cleared
- [ ] Stripe subscription cancelled before execute (script blocks otherwise)
- [ ] Re-running is a safe no-op
- [ ] A user with an active Couple link → `unlinked` audit event recorded
      (R-16) before deletion, and the grant reverted to `free`

## Rollback

Deletion is irreversible by design. Recovery comes from the scheduled
database backup until it rotates (backup runbook: R-36).