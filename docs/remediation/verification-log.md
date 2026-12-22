# Remediation verification log (V-01 … V-15)

**Work item:** R-01 · **Verified:** 2026-12-02 · **Method:** static inspection of repo at `main` = `431f212` + uncommitted tree (same baseline as `GAP_REPORT_V2.md`).
**Legend:** ✅ verified in repo · ⚠️ partially verified · ❌ could not verify — needs owner/prod access

| V-ID | Answer | Evidence |
|---|---|---|
| **V-01** | ✅ `subscription_status` enum = `free`, `pro`, `cancelled`, `pro_lifetime`, `planner_monthly`, `planner_annual`. `user_role` enum = `individual`, `planner`. | `types/database.ts` L7–8; `001_initial_schema.sql` L5; `20260407_planner_mode.sql` L2–4 |
| **V-02** | ✅ `users` columns: `id`, `email`, `stripe_customer_id`, `subscription_status`, `created_at`, `updated_at`, `partner_id`, `couple_invite_code` (varchar 8, unique), `couple_invitee` (bool, default false), `digest_opted_out` (bool, default false), `digest_last_sent` (timestamptz), `role` (default `individual`). **No** `stripe_subscription_id` column. | `types/database.ts` L118–134; migrations `001`, `20260425_couple_mode`, `20260425_digest`, `20260407_planner_mode`, `20260813` |
| **V-03** | ✅ `check_debt_limit()` — `BEFORE INSERT` trigger on `debts`, `SECURITY DEFINER`, selects `subscription_status`; raises only when status = `'free'` and own debt count ≥ 3. Error text: `'Free plan allows a maximum of 3 debts. Upgrade to Pro for unlimited debts.'` Counts **all** `debts` for `new.user_id` (no `client_id` filter, no `archived_at` column exists). Only defined in `001_initial_schema.sql` L128–152 (not redefined later). | `001_initial_schema.sql` L127–152 |
| **V-04** | ✅ Latest bodies: `lookup_inviter` → `20260808_lookup_inviter.sql` (returns id/email/partner_id/subscription_status; grant to `authenticated`). `link_couple` + `unlink_couple` → `20260813_couple_link_rpc.sql` (`link_couple` overwrites invitee status to `'pro'`, sets `couple_invitee`; `unlink_couple` reverts invitee to `'free'`). Partner-read policy recursion fix → `20260814_fix_users_read_partner_policy.sql`. `couple_invite_blocked_for_email` → `20260815_block_invite_to_linked.sql` (grant only `authenticated`, revokes public). | migrations as cited |
| **V-05** | ⚠️ **No caller in repo.** `grep stripe/sync` across `app/`, `lib/`, `*.md` finds only the route file itself plus remediation-plan/gap-report mentions. Comment in the route claims it is called on `/dashboard?upgraded=true`, but no `fetch('/api/stripe/sync')` exists anywhere. ❌ External callers (Vercel cron config, Stripe dashboard, curl scripts, other repos) — **needs owner check** of Vercel project settings and any ops notes. | search results 2026-12-02 |
| **V-06** | ✅ **Writers of `subscription_status` (app code):** (1) `app/api/stripe/webhook/route.ts` L100 (`status` from subscription), L170 (`'pro_lifetime'` one-time), L225 (`'cancelled'`); (2) `app/checkout/success/page.tsx` L78 (`newStatus`); (3) `app/api/stripe/sync/route.ts` L65 (`newStatus`). **SQL writers:** `link_couple` / `unlink_couple` (`20260813`). **Readers (non-exhaustive):** `lib/auth/get-user.ts` (`isPro`/`isLifetime`/`isPlanner`), `app/pricing/page.tsx`, `app/actions/debts.ts` (milestone gating), `app/api/cron/monthly-digest/route.ts` (`.eq(..., 'pro')`), dashboard via `getAuthUser`. | grep `subscription_status` under `app/`, `lib/` |
| **V-07** | ✅ Server action locations: `addDebt` → `app/actions/debts.ts:7`; `updateDebt` → `debts.ts:103`; `deleteDebt` → `debts.ts:128`; `markDebtPaid` → `debts.ts:37` (hard `delete()`); `generateInviteCode` → `app/actions/couple.ts:45`; `sendCoupleInvite` → `couple.ts:59`; `acceptInvite` → `couple.ts:120`; `leaveCouple` → `couple.ts:146`. | grep `export async function` |

| **V-08** | ❌ **Needs owner/Supabase access.** Repo has 10 migrations (`001` … `20260815_block_invite_to_linked.sql`); which are applied in production is only knowable from the Supabase dashboard (`supabase migration list` against the linked project). **AP-01 depends on this answer for `20260815`.** | — |
| **V-09** | ✅ **Owner-confirmed 2026-12-04** (read-only recon queries, pasted in session): `debts WHERE client_id IS NOT NULL` = **0 rows** (0 distinct clients, 0 distinct owners); `clients` table = **0 rows / 0 planners** → R-13 stop condition does NOT trigger; no data affected. Semantics per schema intent: `debts.user_id` = row owner (planner for client debts per old BLUEPRINT), `client_id` = client association; RLS uses `client_id` → `clients.planner_id`. | schema `20260407_planner_mode.sql`; owner query result 2026-12-04 |
| **V-10** | ✅ All money columns are `numeric`, not float: `debts.balance numeric(12,2)`, `debts.interest_rate numeric(5,2)`, `debts.minimum_payment numeric(10,2)`, `payments.amount numeric(10,2)`. Engine-side money is JS `number` with `round2` float rounding (H6 — R-22). | `001_initial_schema.sql` L42–44, L55 |
| **V-11** | ✅ CHECK constraints on `debts`: `balance >= 0`; `interest_rate >= 0 and interest_rate <= 100`; `minimum_payment >= 0`. On `payments`: `amount > 0`. No CHECK on name length or NaN (Postgres numeric rejects NaN on insert). | `001_initial_schema.sql` L42–44, L55 |
| **V-12** | ✅ FK delete behaviour: `auth.users → public.users` **CASCADE**; `users → debts` **CASCADE**; `users → payments` **CASCADE**; `users → milestones` **CASCADE**; `users → clients` **CASCADE** (planner); `debts → payments` **CASCADE**; `debts → milestones` **SET NULL**; `clients → debts/milestones/payments` (via `client_id`) **SET NULL**; `users.partner_id → users` **SET NULL**. Deleting an auth user therefore cascades all personal data (supports R-27 runbook). | `001_initial_schema.sql`, `20260407_planner_mode.sql`, `20260425_couple_mode.sql` |
| **V-13** | ⚠️ There is **no** `digest_enabled` column — the field is `digest_opted_out BOOLEAN NOT NULL DEFAULT FALSE` (migration `20260425_digest.sql`). So digest is **opt-out, default ON** for whoever matches the cron filter (`subscription_status = 'pro'`). This **conflicts** with Blueprint §13.1 explicit opt-in → AP-22 must resolve before widening audience. **Unsubscribe mechanism:** `app/unsubscribe/page.tsx?uid=<user-uuid>` → `unsubscribeByUid` uses **service-role** admin client, validates only `uid.length >= 10`, sets `digest_opted_out = true`. No signed token, no expiry, no auth — **anyone with a user UUID can unsubscribe them** (low harm, but not an unguessable token; note for R-30). Re-enable path: `setDigestOptOut` requires auth. | `20260425_digest.sql`, `app/actions/digest.ts`, `app/unsubscribe/page.tsx` |
| **V-14** | ✅ No `.nvmrc`; no `engines` field in `package.json`. Local Node at audit: **v24.13.0**. Scripts present: `dev`, `build`, `start`, `lint` (eslint), `test` (`vitest run`), `test:watch`, `test:coverage`. **No** `typecheck` script yet (R-03 adds it). CI must pin a Node version explicitly (recommend ≥ 20; align with Vercel runtime — owner to confirm). | `package.json`; `node --version` |
| **V-15** | ✅ `PayoffResult` shape (`lib/calculator/types.ts` L34–43): `strategy`, `months: MonthlySnapshot[]`, `debtFreeDate: string`, `debtFreeMonths: number`, `totalInterestPaid`, `totalAmountPaid`, `interestSavedVsMinimum`, `payoffOrder: DebtPayoffEvent[]`. **No** `hitMaxMonths` / `warnings` / `calculationVersion` yet (R-21 adds). **Consumers:** `app/dashboard/_components/payoff-calculator.tsx` (`calculateBoth` ×2: baseline + active), `payoff-chart.tsx` (`PayoffResult` prop), `csv-export-button.tsx` (re-runs engine from props), `app/dashboard/export/page.tsx` (print), `app/api/cron/monthly-digest/route.ts` (`calculate`), `app/_components/interest-calculator.tsx` (`calculate`), tests in `lib/calculator/__tests__/engine.test.ts`. | grep `PayoffResult\|calculateBoth` |

## R-38 addendum — blog automation status (2026-12-08)

**Answer (owner, confirmed in session):** the biweekly GitHub Actions blog
pipeline **does not exist anywhere** — not in this repo
(`.github/workflows/` holds only the CI workflow; blog posts are static,
hand-written pages) and not in another repository. Recorded as
**not-implemented** (Gap §1.9 → Blueprint §13.3 status annotated).

- **No workflow was added** — plan R-38 explicitly forbids building it here.
- If it is ever built: it must only open PRs; **never auto-publish**
  financial content (Blueprint §13.3 — human fact-check mandatory).

## R-42 phase 2a — BM/EN locale routing (2026-12-19)

- AP-29 approved next-intl (`en` default, `ms` prefixed, `as-needed`), UI-only, phased. Separate plan: `docs/remediation/R-42-i18n-plan.md`.
- `proxy.ts` composes next-intl locale rewriting with the Supabase session refresh; protected redirects are locale-aware (`/ms/dashboard` → `/ms/login`, `/dashboard` → `/login`).
- Verified with `npm run build` and `next start`: `/`, `/pricing` 200 (`lang=en`); `/ms/pricing`, `/ms/login` 200 (`lang=ms`, Malay copy); `/ms/blog` 200; `/ms/dashboard`, `/ms/dashboard/export` 307 → `/ms/login`; `/dashboard` → `/login`; `/sitemap.xml`, `/api/stripe/webhook` unaffected (405).
- `npx tsc --noEmit`, `npm run lint` (0 errors; only the 3 pre-existing `couple-mode` warnings), `npx vitest run` (293 incl. new 3-message parity test), `npm run build` all green.
- Remaining: phase 2b dashboard components + phase 3 marketing (see plan status section).

## R-42 phase 2b — remaining dashboard components (2026-12-19)

- Translated `DashboardExtra` namespace (en/ms) across couple mode (incl. invite-link display/copy), digest settings, edit-debt dialog, record-payment form, onboarding steps, milestone badges/toasts, CSV export menu, ad placeholders, logout button.
- Milestone toasts moved from a static map to `useMilestoneToasts()` so ms copy is locale-aware.
- Fixed build blocker: `lib/i18n/path.ts` must stay client-safe (no `next/headers`); moved `getCurrentLocale` to `lib/i18n/locale-server.ts` and updated actions/get-user/confirm route imports.
- `npx tsc --noEmit` clean; `npm run lint` 0 errors/0 warnings; `npx vitest run` 293 passed; `npm run build` succeeds.

## R-42 shipping log (2026-12-19)

- PR #10 (phase 2a) squash-merged as `eace81f`; PR #11 (phase 2b) squash-merged as `d14f42d`. CI check `typecheck · lint · test · build` passed on both.
- Remaining: phase 3 marketing/blog copy (home, pricing, about, contact, terms, privacy, unsubscribe; blog prose out of scope per AP-29) and the password-reset link localization gap.

## R-42 phase 3 — BM/EN marketing UI + blog routing (2026-12-19)

- New `Marketing` namespace (en/ms) covering nav, hero, stats, features, how-it-works, comparison, FAQ, CTA, footer, pricing plans/FAQ, about, contact, terms, privacy, unsubscribe, blog listing chrome.
- en/ms key parity verified (no missing/extra keys).
- `npx tsc --noEmit` clean; `npm run lint` 0 errors/0 warnings; `npx vitest run` 293 passed; `npm run build` succeeds.
- Runtime (`next start -p 3001`): `/ms/about`, `/ms/pricing`, `/ms/blog`, `/ms/contact`, `/ms/terms`, `/ms/privacy`, `/ms/unsubscribe` all 200 with `lang=ms` and Malay body copy; English equivalents unchanged; `/sitemap.xml` 200.

## R-42 shipping log (2026-12-19)

- PR #10 (phase 2a) squash-merged as `eace81f`; PR #11 (phase 2b) squash-merged as `d14f42d`. CI check `typecheck · lint · test · build` passed on both.
- Phase 3 ready to ship; remaining: phase 4 follow-ups and the password-reset link localization gap.

## R-42 phase 4 — follow-ups (2026-12-19)

**Password-reset link localization — DONE** (`lib/auth/actions.ts:120`): `requestPasswordReset` redirectTo now uses `localizePath(locale, '/reset-password')`, so reset links land on `/ms/reset-password` for Malay instead of the root English page. Verified `/ms/reset-password` renders `lang=ms` (200).

**Sitemap — DONE** (`app/sitemap.ts`): emits en + ms variants for all 11 public URLs (homepage `/ms` + `/ms/pricing`, `/ms/blog`, `/ms/about`, `/ms/contact`, `/ms/terms`, `/ms/privacy` and blog posts). `/sitemap.xml` returns 200 with all ms entries.

**Deferred / out of scope per AP-29:**
- hreflang alternates — deferred (requires server-side pathname in the shared `[locale]` layout; a client-component attempt caused a 500 on SSR and was reverted). Optional follow-up.
- email localisation — out of scope (transactional emails stay English).
- blog content translation — out of scope (posts stay mixed EN/BM).

`npx tsc --noEmit`, `npm run lint`, `npx vitest run` (293 passed), `npm run build` all green.

## R-40 addendum — lifetime first-100 cap (implemented 2026-12-18)

**Status:** ✅ Implemented and verified. D-09 was already APPROVED (2026-12-18),
which unblocked R-40 (R-41 remains blocked by R-34 AP-26 + planner interviews
+ consent/audit design — see plan Phase 6 table).

**What changed**
- New migration `20261219_lifetime_first100_cap.sql`: `lifetime_reservations`
  table (RLS, no policies; SECURITY DEFINER access) + `reserve_lifetime_slot`
  (auth.uid()-scoped, `pg_advisory_xact_lock`, counts purchasers + in-flight),
  `confirm_lifetime_reservation` (webhook re-check, idempotent, strict refuse
  when full), `release_lifetime_reservation` (expired session), and
  `get_lifetime_cap_state` (read-only aggregate for pricing).
- `app/api/stripe/checkout/route.ts`: payment mode now calls
  `reserve_lifetime_slot` (atomic) instead of the racy read-then-count; false → 400 sold out; RPC error → 500 fail-closed.
- `lib/billing/process-event.ts` + `app/api/stripe/webhook/route.ts`:
  `checkout.session.completed` (paid) confirms the reservation before granting;
  `checkout.session.expired` releases it early. `lifetimeCap` is optional in
  `ProcessDeps` (wired by the webhook route in production; legacy unit tests
  without it exercise the old path).
- `app/pricing/page.tsx`: uses `get_lifetime_cap_state` and shows sold-out
  messaging (lifetime card hidden) when the cap is reached.

**Tests (all green)**
- `supabase/tests/lifetime_cap.test.sql` (17 assertions): boundary 99→reserve ok /
  100→denied; in-flight counting; expired reservation not counted; one
  reservation per caller; confirm clears + idempotent + refuses when full;
  cap-state view; structural advisory-lock assertion; anon executable.
- `supabase/tests/lifetime_cap_concurrency.test.sql` (genuine two-session race
  via dblink): 2 concurrent reserves at count 99 → exactly one wins, no oversell.
- `lib/billing/__tests__/process-event.test.ts`: cap refuses (not granted, ignored, alert, no email) / confirms (granted, one email) / expired releases.
- `app/api/stripe/checkout/__tests__/route.test.ts`: payment mode reserved → 200; sold out → 400 no session; RPC error → 500.

**Evidence:** `supabase test db` → 340 pass (24 files, idempotent across runs);
`npx vitest run` → 285 pass; `tsc --noEmit` clean; `npm run lint` 0 errors
(3 pre-existing warnings in `couple-mode.tsx`, not from this work);
`npm run build` succeeds. Stack stopped after testing (RAM rule).

**Residual risk / notes**
- Abandoned lifetime checkouts hold a reservation until `checkout.session.expired`
  or the 24h TTL (aligned with the default Stripe session lifetime). If the
  owner wants faster slot release, shorten the Stripe session expiry and match
  the reservation TTL (follow-up, not done here).
- The strict-refuse path (confirm with no valid reservation AND cap full) is a
  rare reconciliation edge; it alerts admin rather than overselling.

## Open items for the owner

1. **V-05** — ✅ fully closed: `/api/stripe/sync` deleted from repo (R-08 merged); no Stripe webhook destinations configured (Workbench empty state); no Vercel cron calls stripe/sync (only `/api/cron/monthly-digest` active). AP-05/R-08 closed.
2. **V-08** — ✅ answered: `20260815_block_invite_to_linked.sql` IS applied to production (confirmed via `supabase migration list --remote`). Unblocks AP-01/R-02.
3. **V-09** — ✅ answered: `SELECT count(*) FROM debts WHERE client_id IS NOT NULL` = **0** rows on production. R-13 stop condition does NOT trigger. Unblocks R-13.
4. **AP-03** — ✅ resolved: owner ran R-05 recon queries against production (2026-12-22). Correction policy confirmed: per-user, owner-approved actions only.

## R-05 — Read-only damage assessment (H1–H4) — results (2026-12-22)

Run against production project `qwhcqfwsjzsamrtyudlq`. All queries `BEGIN TRANSACTION READ ONLY`.

### Findings

| Check | Result | Interpretation |
|-------|--------|----------------|
| H1: free users with Stripe customer | **0** | No victims — free users have no Stripe customer on record |
| H2: cancelled users with Stripe customer | **1** | **1 victim** — cancelled user who has a Stripe customer ID (paid status may have been overwritten or not updated) |
| H3: couple invitees with Stripe customer | **0** | No victims — no entitlement overwrite via Couple Mode |
| H4: cancelled users exceeding 3-debt limit | **1 victim / 4 debts** | **1 victim** — cancelled user with 4 debts (above Free plan limit of 3) |

### Aggregate counts (production)

- `pro_lifetime_total`: 0
- `pro_total`: 2
- `planner_total`: 0
- `couple_invitee_total`: 1
- `currently_linked_pairs`: 2
- `cancelled_users_total`: 1

### Corrections needed (per-user, owner-approved — AP-03)

1. **H2 victim** — cancelled user with Stripe customer: investigate whether a paid subscription/lifetime payment was overwritten to `cancelled`. Correction: set `subscription_status` to the correct paid status (pro_lifetime or pro) based on Stripe records.
2. **H4 victim** — cancelled user with 4 debts: either restore paid status (if they should still be paid) or enforce the debt limit (block/delete excess debts). Correction depends on H2 investigation outcome.

**No data changes made by executor.** Corrections are separate per-user owner-approved actions. Log each applied correction in this section under "Corrections applied".

