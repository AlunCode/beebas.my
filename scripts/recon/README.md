# R-05 — Read-only recon (H1–H4 damage assessment)

**AP-03:** Owner runs these scripts. **No writes, ever.** Every SQL file opens `BEGIN TRANSACTION READ ONLY`. The Node script only calls Stripe list/get APIs.

## What you need

- Supabase SQL editor access to **production** (or `psql` with a read-only role)
- `STRIPE_SECRET_KEY` (live) in your shell — never commit it
- Node 24

## Steps

### 1. DB-side counts (Supabase SQL editor)

Run each file in order and copy the result counts into `docs/ops/reports/2026-12-recon.md`:

| File | Answers |
|---|---|
| `01_h1_h2_candidates.sql` | H1/H2: users with `stripe_customer_id` whose DB status may not match Stripe (`free` / suspicious) |
| `02_h3_couple_entitlement.sql` | H3: `couple_invitee = true` + has Stripe customer; plus invitees reverted to `free` |
| `03_h4_debt_limit.sql` | H4: `cancelled` users with > 3 debts; debt counts and max `created_at` |
| `04_planner_and_invites.sql` | V-09 planner `client_id` rows + unexpired invite codes (feeds R-13 / R-15) |

Each script also emits a **candidate JSON array** (customer ids + DB status only — no emails, no names) as the last result set. Save that to a local file, e.g. `recon-candidates.json` (do **not** commit).

### 2. Stripe-side check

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
