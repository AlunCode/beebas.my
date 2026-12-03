# R-05 — Read-only recon (H1–H4 damage assessment)

**AP-03:** Owner runs these scripts. **No writes, ever.** Every SQL file opens `BEGIN TRANSACTION READ ONLY`. The Node script only calls Stripe list/get APIs.

## What you need

- Supabase SQL editor access to **production** (or `psql` with a read-only role)
- `STRIPE_SECRET_KEY` (live) in your shell — never commit it
- Node 24

## Steps

### 1. Generate candidate list (easiest path)

```powershell
$env:SUPABASE_URL = 'https://YOUR-PROJECT.supabase.co'
$env:SUPABASE_SERVICE_ROLE_KEY = 'eyJ...'   # service role — read only usage; never commit
node scripts/recon/extract-candidates.mjs
# → writes recon-candidates.json (gitignored)
```

Alternatively run `01_h1_h2_candidates.sql` / `02_h3_couple_entitlement.sql` in the
Supabase SQL editor and save the **last result set** (JSON array) as
`recon-candidates.json`.

### 2. Audit Stripe side

```powershell
$env:STRIPE_SECRET_KEY = 'sk_live_...'   # your key, not committed
node scripts/recon/stripe-audit.mjs recon-candidates.json
```

The script, for each candidate:

- lists subscriptions (`status=all`) → derives expected status (`active`/`trialing` → paid; `canceled` → cancelled)
- lists recent invoices/payment intents → detects a succeeded **one-time** payment (expected `pro_lifetime`)
- prints a table: `customer_id | db_status | stripe_status | expected | MISMATCH?`
- for H4 customers, prints `subscription.canceled_at` so you can compare with debt `created_at` from step 1 file `03`

Output goes to stdout and to `recon-stripe-results.json` (local only).

### 3. Fill the report

Copy counts + mismatch rows (customer id prefix only) into `docs/ops/reports/2026-12-recon.md`. **No emails, names, or full UUIDs in git.**

### 4. Corrections

Any fix to a user's `subscription_status` is a **separate, per-user, owner-approved** action (AP-03). Log each one in the report under "Corrections applied". Do not batch-update from these scripts.

## Safety

- Grep gate: `grep -RE 'UPDATE|INSERT|DELETE|DROP|TRUNCATE|ALTER' scripts/recon/` must only match comments/README.
- SQL: `BEGIN TRANSACTION READ ONLY` — any write attempt aborts.
- Node: only `stripe.subscriptions.list`, `stripe.invoices.list`, `stripe.paymentIntents.list`, `stripe.customers.retrieve`.
