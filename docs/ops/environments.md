# Environments & separation (R-37)

Blueprint §16.1/§16.4: environments must be separate so preview testing can
never touch production money or data.

## Matrix

| Concern | Local | Vercel Preview | Vercel Production |
|---|---|---|---|
| Supabase | local stack (Podman, `supabase start`) — project URL `http://127.0.0.1:54321` | **should** be a separate (test) Supabase project | production Supabase project |
| Stripe | test mode (`sk_test_…`, `whcse_`→`whsec_` test endpoint) | **test mode only** | **live mode only** (`sk_live_…`) |
| Resend | test domain / mailbox (Mailpit locally) | test or production domain (transactional only) | production domain |
| Sentry | none / disabled | `SENTRY_DSN` preview project (`environment=preview`) | `SENTRY_DSN` production (`environment=production`) |
| Cron | manual | preview crons discouraged (Vercel disables them by default on preview) | `0 8 1 * *` UTC (16:00 MYT) |
| Secrets | `.env.local` (never committed) | Vercel **Preview** env group | Vercel **Production** env group |

Public values (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
`NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`) are safe in the client bundle —
guarded from *secret* leakage by `npm run check:bundle` (R-37).

## Owner confirmations (pending, R-37)

- [ ] Vercel → Project → Settings → Environment Variables: preview uses
      **test-mode Stripe + a non-production Supabase** (if preview currently
      inherits production values, split them — this is the one action that
      prevents preview traffic hitting live money).
- [ ] Deploy hooks / cron enabled only for production.
- [ ] Google OAuth redirect URLs: production origin in Google Console and
      Supabase Auth URL configuration (both preview + production origins
      listed if OAuth should work in preview).

## Rules

- Never reuse a key across Stripe test/live or across Supabase projects.
- Rotations update BOTH Vercel env groups (see `incident-response.md` §3).
- Local `.env.local` mirrors **test** credentials only.