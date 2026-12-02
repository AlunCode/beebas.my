# BeeBas — Implementation Gap Report (Blueprint V2)

**Audit date:** 2026-12-02
**Repository:** `debtfree/` @ `main` = `431f212` (*feat(couple): add couple linking with invite flow*) plus uncommitted working-tree changes (couple invite-by-email, open-redirect guard, email templates, `20260815_block_invite_to_linked.sql`).
**Compared against:** `BEEBAS_BLUEPRINT_V2.md` (Draft for implementation review).
**Method:** Static inspection of routes, server actions, Supabase migrations/RLS, Stripe handlers, calculator engine + tests, cron, CI, and env config. `vitest run` executed: **18/18 engine tests pass**.
**Status vocabulary:** `Implemented` · `Partial` · `Missing` · `Contradictory` · `Risky`

> No code was changed during this audit. Items marked `OPEN_DECISION` in the blueprint remain unresolved and are **not** decided here.

---

## 0. High-risk issues (read first)

Ordered per Blueprint §19.2.

| # | Risk area | Finding | Severity |
|---|-----------|---------|----------|
| H1 | **Billing entitlements** | `app/checkout/success/page.tsx` defaults `newStatus = 'free'` and writes it whenever the logged-in user has a `stripe_customer_id`. Visiting `/checkout/success` **without** a `session_id` (or with a non-payment/non-subscription session) downgrades any user — including `pro_lifetime` — to `free` until a webhook corrects it. The page also never verifies the retrieved Checkout Session belongs to the current user (`session.metadata.supabase_user_id` / `session.customer` vs. `user.stripe_customer_id` are not compared). | **Critical** |
| H2 | **Billing entitlements** | `app/api/stripe/sync/route.ts` claims to "preserve lifetime and planner statuses" but sets `newStatus = 'free'` whenever no active/trialing subscription exists. A **lifetime** purchaser (no Stripe subscription) who triggers sync is downgraded to `free`. Mitigating factor: no caller of this endpoint was found in the codebase — it appears to be dead code, but it is still deployed and authenticated users can POST to it. | **High** |
| H3 | **Couple Mode entitlements** | `link_couple()` (migration `20260813`) overwrites the invitee's `subscription_status` with `'pro'` and sets `couple_invitee = true`. `unlink_couple()` reverts that user to `'free'`. If the invitee had **`pro_lifetime`** or an **active paid `pro`/planner subscription**, accepting then leaving Couple Mode destroys their independently purchased entitlement — a direct violation of Blueprint §8.2. | **High** |
| H4 | **Free-limit enforcement** | The DB trigger `check_debt_limit()` only raises when `subscription_status = 'free'`. A **`cancelled`** user (webhook sets this on subscription deletion) is *not* blocked at the database level and can insert unlimited debts via the API/RLS. UI blocks it (`debt-form.tsx` `atLimit`), but Blueprint §20.8 requires server-side enforcement. | **High** |
| H5 | **Financial calculation** | In `lib/calculator/engine.ts`, unused extra-payment budget is **silently dropped**: `extraLeft` is only applied to priority debt index 0 and is never carried forward or redistributed within the month; `extraPool` only grows by rolled-over minimums. When the priority debt clears mid-month, the remainder of the user's extra budget is lost that month — schedules can be pessimistic vs. the documented baseline (§6.1/§6.4; "how excess funds are rolled to the next debt" is undefined and unimplemented). | **High** |
| H6 | **Financial calculation** | Engine uses binary floating point with `Math.round(n * 100) / 100` — violates §6.5 (decimal-safe arithmetic, integer minor units, documented rounding point). No tests for RM0.01/RM0.05/large-balance/fractional-interest rounding. | **High** |
| H7 | **Cross-user data / RLS** | Planner RLS policy `debts: planner access through client` uses `FOR ALL USING (...)` with no separate `WITH CHECK`: (a) a planner can INSERT/UPDATE rows with an **arbitrary `user_id`** as long as `client_id` is their own client — writing into any user's dashboard; (b) any authenticated user can set `client_id` on their own row to inject data into a planner's client view. Blueprint §10.2 explicitly warns `client_id` must not be the only security boundary. No cross-user/guessed-UUID RLS tests exist. | **High** |
| H8 | **Couple Mode security** | Invite codes are 8 chars, stored **plaintext** in `users.couple_invite_code`, **never expire**, and there is **no rate limiting** on generation, `lookup_inviter` enumeration, or redemption (§8.3 requires random, expiring, preferably hashed tokens + rate limits). Single-use is only enforced indirectly (code cleared on link). | **Medium** |
| H9 | **Couple Mode governance** | No audit records for invitation, acceptance, revocation, or unlinking (§8.1). Sharing permissions are all-or-nothing (full read of partner's debts); `OPEN_DECISION` D-14 unanswered. | **Medium** |
| H10 | **Webhook robustness** | Stripe webhook verifies signatures ✅ but has **no idempotency** (no event-ID dedup): Stripe retries can re-send payment-confirmation emails; no `billing_events` log (§7.4/§7.5). Unhandled: refunds, chargebacks, trial-ending, `invoice.payment_failed` distinct handling, portal-only changes. | **Medium** |
| H11 | **Core journey** | **Password reset is missing entirely** — no forgot/reset password page, route, or server action (only Supabase's built-in capability, unexposed). Blueprint §20.1 acceptance requires it. | **Medium** |
| H12 | **Ops** | No CI workflow (only `.github/workflows/keepalive.yml`). No typecheck/lint/test/build/migration gate before deploy; no Sentry/monitoring; no documented backup/restore test (§16). | **Medium** |

---

## 1. Capability gap table (Blueprint §19.2 format)

### 1.1 Repository & stack (§12, §19.1)

| Capability | Status | Evidence | Risk / gap | Recommended action |
|---|---|---|---|---|
| Next.js / React / TS versions | **Implemented** | `package.json`: next `16.2.4`, react `19.2.4`, typescript `^5`, tailwind `^4`, `@base-ui/react` | Matches blueprint target versions | None; re-verify before upgrades |
| `proxy.ts` instead of `middleware.ts` | **Implemented** | `proxy.ts` → `lib/supabase/middleware.ts` `updateSession` | Next 16 convention confirmed | None |
| Async `searchParams` convention | **Implemented** | `dashboard/page.tsx`, `checkout/success/page.tsx` use `Promise<...>` + `await` | — | None |
| Route/module map | **Implemented** | `app/` routes enumerated (auth, dashboard, pricing, blog×10, api/stripe×4, api/cron, invite, export, unsubscribe, legal) | Module boundaries implicit; §12.3 labels not adopted (acceptable — §12.3 says follow existing structure) | No reorganisation |
| Server-only secrets | **Implemented** (assumed) | `lib/supabase/admin.ts`, webhook uses service role server-side; client uses anon key | Not bundle-audited in this pass | Spot-check `next build` output for service-role leakage |
| AGENTS.md / CLAUDE.md | **Missing** | None in repo (only `node_modules/recharts/AGENTS.md`) | Blueprint §1.3 working rules reference them | Create a short `AGENTS.md` pointing at Blueprint V2 |
| Validation schema library | **Missing** | `addDebt`/`updateDebt` use raw `parseFloat` on FormData; no zod adopted anywhere | §12.5 "validate at server boundary"; NaN/negative inputs reach DB checks only | Adopt a schema lib or add explicit server-side checks before Stage 2 |

### 1.2 Auth & sessions (§11.1)

| Capability | Status | Evidence | Risk / gap | Recommended action |
|---|---|---|---|---|
| Email/password signup + login | **Implemented** | `lib/auth/actions.ts`, `app/(auth)/login`, `signup` | — | None |
| Email verification | **Implemented** | `app/auth/confirm/route.ts` + `emailRedirectTo` | Uncommitted refinements in tree | Commit + test PKCE flow end-to-end |
| Password reset | **Missing** | No route/action/UI found | Acceptance §20.1 | Add forgot-password + reset-password pages |
| SSR session refresh / route protection | **Implemented** | `lib/supabase/middleware.ts` protects `/dashboard`, `/onboarding`; `getAuthUser` redirects | `/checkout/success` and `/unsubscribe` rely on their own checks — verify | Add `/checkout/success` to protected list or verify per-page guard |
| Open-redirect guard | **Implemented** (uncommitted) | `lib/auth/redirect.ts` `safeRedirectPath` used in login/signup | Not yet committed | Commit + test (`NEXT_STEPS` C8) |
| Google OAuth | **Implemented** | `social-buttons.tsx` | — | Verify provider enabled in prod |
| Rate limiting on auth | **Missing** | None found | §11.3 | Add Upstash/Vercel KV rate limits (Stage 2) |

### 1.3 Data model & RLS (§10, §11.2)

| Capability | Status | Evidence | Risk / gap | Recommended action |
|---|---|---|---|---|
| Core tables (users, debts, payments, milestones) | **Implemented** | `001_initial_schema.sql` | Payments table is **never written by app code** (see §1.6) | Resolve D-05 first |
| RLS enabled + default deny on user tables | **Implemented** | `001_initial_schema.sql` own-row `FOR ALL` policies on users/debts/payments/milestones | Couple SELECT policy on debts added in `20260425`; payments/milestones **not** partner-readable (inconsistent with "see each other's debts together") | Decide whether partners should see payments/milestones; keep consistent |
| Planner RLS (`clients`, `client_id` policies) | **Partial / Risky** | `20260407_planner_mode.sql` | H7: `FOR ALL USING` without `WITH CHECK`; `client_id` sole boundary | Redesign policies with explicit `WITH CHECK`; add cross-planner tests before any planner launch |
| Partner read of `users` row | **Implemented** | `20260813` + fix `20260814` (infinite-recursion fix) | Partner can read partner's full `users` row — includes `stripe_customer_id`, `couple_invite_code`, `digest_*` | Narrow column exposure via a view or restricted projection |
| Invite-link RPCs | **Implemented** | `lookup_inviter`, `link_couple`, `unlink_couple`, `couple_invite_blocked_for_email` (`20260808`, `20260813`, `20260815`) | H8 (plaintext, no expiry, no rate limit); `couple_invite_blocked_for_email` is an intentional email-enumeration surface (documented in migration) | Hash + expiry + rate limit before Couple Mode promotion |
| Cross-user access tests | **Missing** | Only `lib/calculator/__tests__/engine.test.ts` exists | §11.2 "test cross-user access incl. guessed UUIDs" | Add pgTAP/Supabase test or scripted REST probes |
| Migration hygiene | **Implemented** | Append-only dated migrations; `20260814` fixes `20260813` in a new file | Working tree has uncommitted migration `20260815` | Commit; never edit applied migrations |
| Entitlement schema (§7.4) | **Missing / Contradictory** | Single `subscription_status` enum + `role` on `users`; no `billing_*`/`entitlements`/`plan_definitions` tables | Directly contradicts §7.4 "do not use one overloaded field as sole source of access control" | Stage 2: introduce entitlement tables via migration; keep enum as derived cache only |

### 1.4 Billing & entitlements (§7)

| Capability | Status | Evidence | Risk / gap | Recommended action |
|---|---|---|---|---|
| Checkout session created server-side | **Implemented** | `app/api/stripe/checkout/route.ts`; metadata `supabase_user_id` | Customer↔user mapping stored on `users.stripe_customer_id` | — |
| 14-day trial | **Implemented** (currently live) | `trial_period_days: 14` in checkout | `OPEN_DECISION` D-01 — trial still active in code | Owner decision; do not remove without decision |
| Webhook signature verification | **Implemented** | `webhook/route.ts` `constructEvent` | — | — |
| Webhook idempotency / event log | **Missing** | No event-ID dedup, no `billing_events` | H10; §7.5 | Add processed-events table + unique constraint |
| Subscription lifecycle events | **Partial** | Handled: `created/updated/deleted`, `checkout.session.completed` (one-time) | Missing: refunds, chargebacks, `invoice.payment_failed` nuance, trial-ending emails, portal-only change reconciliation | Extend switch; add reconciliation job |
| Success-page entitlement grant | **Risky** | `checkout/success/page.tsx` | H1: no session-ownership check; defaults to `free`; one-time payment writes `'pro'` while webhook writes `'pro_lifetime'` (**contradictory**) | Verify session ownership; never write `free` from this path; align lifetime status |
| `/api/stripe/sync` fallback | **Risky / possibly dead** | No caller found in repo | H2: can downgrade lifetime users | Fix preservation logic or delete endpoint |
| Customer portal | **Implemented** | `app/api/stripe/portal/route.ts` | — | — |
| Entitlement ≠ success URL | **Partial** | Webhook is authoritative; success page also writes (H1) | §7.5 "never grant solely because browser redirects" — session verified via Stripe API but ownership not checked | See H1 |
| Cancellation → Free, data kept | **Implemented** | Webhook `deleted` → `cancelled`; README documents hidden-debts behaviour | H4: DB limit trigger ignores `cancelled`; D-03 (edit after cancel) currently **allowed** — still `OPEN_DECISION` | Fix trigger to treat `cancelled` like `free`; record D-03 decision |
| Prices (RM19 / RM149 / RM80) | **Implemented** | `app/pricing/page.tsx`, env price IDs | Lifetime "first 100" cap (D-09) **not enforced anywhere** | Decide D-09; if active, enforce cap server-side |
| Planner pricing (RM49/RM468) | **Missing** | No planner section on pricing page; NEXT_STEPS A25–A28 ⬜ | D-02 (20 vs 50 clients) open; no Stripe planner products | Do not build until D-02 + validation |
| Pro feature gating (server-side) | **Partial** | Export page `isPro` redirect ✅; CSV/PDF buttons client-gated ✅; DB debt limit ✅ (free only); custom category form-gated ✅ | Digest cron filters only `subscription_status = 'pro'` — **lifetime & planner users excluded** from a Pro feature | Widen cron filter to all pro statuses |
| Milestone badges | **Partial** | `markDebtPaid` awards `first_debt_paid`, `halfway_point`, `all_debts_paid` | `streak_3/6/12_months` enum values never awarded | Implement streak tracking or drop values (Phase 2) |

### 1.5 Calculation engine (§6)

| Capability | Status | Evidence | Risk / gap | Recommended action |
|---|---|---|---|---|
| Snowball / avalanche sorting | **Implemented** | `engine.ts` `sortDebts` | — | — |
| Monthly interest `balance × rate / 12` | **Implemented** | `engine.ts` L67-68 | Legacy baseline only; no Malaysian product methods (D-06 open) | Label as approximation in UI (Stage 1) |
| Minimums first, extra to priority debt | **Implemented** | `engine.ts` L65-79 | H5: leftover extra dropped; budget-below-minimums (D-07) unhandled — engine pays minimums regardless and can negative-amortise to the 600-month cap with no warning | Define & implement excess-fund rollover; decide D-07 |
| Rollover of cleared debt's minimum | **Implemented** | `engine.ts` L105-111 | Only the minimum rolls; unconsumed extra does not (H5) | Fix with H5 |
| 600-month safety cap | **Implemented** | `MAX_MONTHS = 600` | Result does **not** flag that the cap was hit (§6.6 requires it) | Add `hitMaxMonths` to `PayoffResult` |
| Baseline comparison (min-only) | **Implemented** | `calculate()` / `calculateBoth()` | `calculateBoth` uses snowball min-only baseline for both — acceptable but undocumented | Document in assumptions text |
| Decimal-safe money | **Missing** | `round2` float rounding (H6) | §6.5 | Migrate to integer sen or `decimal.js`; add rounding tests |
| Engine purity / versioning | **Partial** | Pure module, no DB/React imports ✅ | No input-snapshot version, no `calculation_version` id, no warnings array (§6.6) | Add version + warnings to `PayoffResult` |
| Input validation (negatives, zero balance) | **Missing** | Engine trusts inputs; DB checks only on write | §6.7 invalid-input scenarios | Guard in engine + tests |
| Test coverage vs §6.7 | **Partial** | 18 tests pass: ordering, rollover, zero-interest, single debt, snapshots, savings | **Missing:** budget < total minimums; equal balances; equal rates; extra clears debt mid-period (only indirectly); rounding edges; 600-month cap; invalid negatives; large balances; fixed regression reference examples | Add scenarios in Stage 1 before any formula change |
| Assumptions visible in UI | **Partial** | Disclaimers on landing/pricing/about/export; payoff calculator shows strategy blurbs | Dashboard estimates not individually labelled "estimate"; no linked assumptions panel; no "why this debt prioritised" explanation beyond one-liner | Stage 1 UI work (§5.3, §17) |

### 1.6 Payments, progress & data lifecycle (§4.1, §10.3, D-05)

| Capability | Status | Evidence | Risk / gap | Recommended action |
|---|---|---|---|---|
| Record payments | **Missing** | No code references `from('payments')` anywhere | Tables + RLS exist but unused; Phase 2 payment history absent | Resolve D-05 (manual-balance vs ledger) before building |
| Balance updates | **Implemented** (manual model de facto) | `updateDebt` edits `balance` directly; `markDebtPaid` **deletes** the row | D-05 unanswered; deleting a paid debt destroys history (original balance, payment trail) — contradicts "track payments and see whether balances are reducing" | Decide D-05; consider soft-delete/archive |
| Progress dashboard | **Partial** | Totals, payoff plan, chart, milestones present | Missing: "data last updated" timestamp indicator; progress-since-last-update; explicit estimate labels (§5.3) | Stage 2 UX |
| CSV export | **Implemented** | `csv-export-button.tsx` (summary/schedule/full plan, UTF-8 BOM), Pro-gated | Client-side only; D-12 answered: CSV ✅, XLSX ❌ | Fine; document formats |
| Print-to-PDF report | **Implemented** | `dashboard/export/page.tsx` + print trigger, `isPro` redirect, disclaimer footer | — | — |
| Full account data export | **Missing** | Only debt CSV | §4.1 item 14 | Add full export (debts + payments + profile) |
| Account deletion | **Missing** | Privacy policy *claims* deletion within 30 days; no code/process exists | **Contradictory:** policy promises a process that isn't implemented (§4.1 item 14, §20.13) | Implement documented deletion request flow (or amend policy) |

### 1.7 Couple Mode (§8)

| Capability | Status | Evidence | Risk / gap | Recommended action |
|---|---|---|---|---|
| Invite generation + email | **Implemented** (uncommitted) | `generateInviteCode`, `sendCoupleInvite` (Resend) | H8 | Hash/expiry/rate-limit |
| Accept flow | **Implemented** | `app/invite/[code]` (auth required ✅), `acceptInvite` → `link_couple` | H3 entitlement overwrite | Preserve invitee's existing status (§8.2) |
| Leave/unlink | **Implemented** | `leaveCouple` → `unlink_couple` (either member) | H3: invitee forced to `free` | Only remove a *grant*, never a purchase |
| Partner debt visibility | **Implemented** | Dashboard `.in('user_id', [self, partner])`; RLS SELECT policy | Full visibility; no granular permissions (D-14 open) | Record D-14 decision |
| Revocation / prompt access removal | **Implemented** | `unlink_couple` clears both `partner_id` immediately | RLS re-evaluates per query ✅ | — |
| Audit trail | **Missing** | No audit table/events | §8.1 | Add `sharing_audit` events |
| Expiry / single-use / hashing | **Partial** | Single-use ✅ (cleared on link); expiry ❌; hashing ❌ | §8.3 | See H8 |
| Couple entitlement as separate grant | **Missing** | Implemented as status overwrite (H3) | §8.2 | Model as `entitlement_grant` |

### 1.8 Planner module (§9)

| Capability | Status | Evidence | Risk / gap | Recommended action |
|---|---|---|---|---|
| Schema (clients, client_id FKs, role) | **Implemented** | `20260407_planner_mode.sql`, `types/database.ts` | D-11: schema exists but… | — |
| Planner UI / actions / routes | **Missing** | No `app/actions/planner.ts`, no `/dashboard/planner`, no client CRUD | **D-11 answered: Planner is NOT in the current product** — schema-only | Keep at Stage 4; validate with planners first (§9.3) |
| Planner pricing & client limit | **Missing** | — | D-02 (20 vs 50) open | Do not implement until decided |
| Client consent / audit / portal | **Missing** | — | §9.2–9.3 | Stage 4 design first |
| Client data isolation tests | **Missing** | — | H7 | Required before any planner release |

### 1.9 Email & scheduled jobs (§13)

| Capability | Status | Evidence | Risk / gap | Recommended action |
|---|---|---|---|---|
| Resend integration | **Implemented** | `lib/email.ts` lazy singleton | — | — |
| Monthly digest cron | **Implemented** | `vercel.json` `0 8 1 * *` + `api/cron/monthly-digest` with `CRON_SECRET` ✅, opt-out ✅, monthly idempotency ✅, unsubscribe page ✅ | Filter only `'pro'` (excludes lifetime/planner — §1.4); schedule is **08:00 UTC = 16:00/17:00 MYT**, not Malaysia morning (§13.2 wants user/MYT timezone); no retry/status recording beyond `digest_last_sent`; digest body includes debt names/balances (subject is generic ✅) | Widen status filter; move schedule to MYT-appropriate hour; add send-status/retry table |
| Payment confirmation email | **Implemented** | Webhook + success page both send | **Duplicate risk:** both paths send on the same purchase (no idempotency) | Send from one place only |
| Trial-ending / welcome emails | **Missing** | — | §13.1 optional list | Decide scope |
| Blog automation (biweekly EN+BM draft PRs) | **Missing** | `.github/workflows/` contains only `keepalive.yml`; blog posts are static hand-written pages | §13.3 describes GitHub Actions + GPT pipeline — **not present in this repo** (may live elsewhere: `VERIFY_EXISTING_IMPLEMENTATION`) | Confirm location or mark not-implemented; never auto-publish financial content |
| Contact form | **Implemented** | `app/actions/contact.ts` → Resend to admin | No rate limiting | Add rate limit |

### 1.10 Public pages, SEO, content (§15)

| Capability | Status | Evidence | Risk / gap | Recommended action |
|---|---|---|---|---|
| Public calculator without registration | **Partial** | `app/_components/interest-calculator.tsx` (single-debt interest widget, client-side, no login) | **D-13 answered:** available without registration, but it is *not* a full multi-debt snowball/avalanche payoff calculator | Decide whether to expand scope |
| Legal pages | **Implemented** | `/privacy`, `/terms`, disclaimers on landing/pricing/about/export | Privacy policy promises account deletion that doesn't exist (§1.6) | Align policy with reality |
| SEO fundamentals | **Implemented** | `robots.ts`, `sitemap.ts`, metadata, JSON-LD (blog breadcrumbs/pricing) | Canonical URLs not individually verified | Spot-check |
| Market claims | **Risky** | Landing: "Malaysia's #1", "200+ users" social proof | §15.3: unverified/fabricated statistics prohibited | Substantiate or remove before scale marketing |
| BM/EN localisation | **Missing** | UI strings English-only; BM exists only in blog | §5.4 requires clear Malay *and* English wording | i18n is a Stage 2+ item; flag for planning |
| Ads (AdSense) | **Partial / decision pending** | `AdBanner` in **authenticated Free dashboard** + `PublicAdBanner` on public pages; house-ad placeholder until approved | **D-04 open** — ads currently *are* inside the Free dashboard (the exact question D-04 asks) | Record D-04 decision; keep ads away from debt-entry forms meanwhile |

### 1.11 Operations (§16)

| Capability | Status | Evidence | Risk / gap | Recommended action |
|---|---|---|---|---|
| CI (typecheck/lint/test/build) | **Missing** | Only `keepalive.yml` | §16.2 | Add GitHub Actions workflow running `tsc`, `eslint`, `vitest`, `next build` |
| Calculation tests in CI | **Missing** (local only) | Tests pass locally (18/18) | Regression gate absent | Wire into CI |
| Monitoring (Sentry) | **Missing** | Not in deps; NEXT_STEPS #40 ⬜ | §16.3 | Approve Sentry or equivalent |
| Environments / secrets | **Partial** | `.env.example` documents vars; README deploy steps | No staging evidence; `.env.local` present locally (never commit) | Confirm Vercel env separation |
| Backup / restore | **Missing (documentation)** | Not in repo | §11.5 | Verify Supabase plan PITR; document + test restore |
| Release checklist | **Missing** | — | §16.4 | Adopt as PR template |

---

## 2. Blueprint §19.1 checklist status

- [x] Confirm Next.js, React, TypeScript versions — **16.2.4 / 19.2.4 / TS5**
- [x] Inspect `package.json` and lockfile — done
- [x] Map routes and major modules — done (§1.1)
- [x] Inspect Supabase client setup — server/client/admin split confirmed
- [x] Inspect migrations and actual schema — 10 migrations; `types/database.ts` matches
- [x] Inspect RLS on every user-data table — done (H7, H8 gaps)
- [x] Inspect auth flows and session handling — done (password reset missing)
- [x] Inspect Stripe checkout/portal/webhook — done (H1, H2, H10)
- [x] Inspect calculation engine and tests — done (H5, H6; 18 tests pass)
- [x] Inspect payment/balance update behaviour — done (D-05 unresolved; payments table unused)
- [x] Inspect Couple Mode — done (H3, H8, H9)
- [x] Inspect Planner implementation — schema only, no app module (D-11)
- [x] Inspect email and cron — done (digest pro-only filter, UTC schedule)
- [x] Inspect blog automation — **not present in repo**
- [x] Inspect Vercel deployment and env vars — `vercel.json` cron only
- [x] Inspect monitoring, backups, recovery — **all missing/undocumented**

## 3. Open-decisions register — audit resolutions

| ID | Question | Audit evidence (does **not** replace owner decision) |
|---|---|---|
| D-01 | 14-day no-card trial still required? | **Active in code** (`trial_period_days: 14`) and advertised on pricing/home |
| D-02 | Planner client limit 20 or 50? | **No enforcement exists anywhere** (no planner app code) |
| D-03 | Edit existing debts after Pro cancellation? | **Currently allowed** — `updateDebt`/`deleteDebt` have no status check; UI hides >3 debts |
| D-04 | Ads inside authenticated Free dashboards? | **Currently implemented** (`AdBanner` slots mid/bottom on dashboard for `!pro`) — awaiting decision |
| D-05 | Payment entry changes balance, or manual? | **Neither implemented for payments**; de-facto manual balance model; `payments` table unused; `markDebtPaid` deletes rows |
| D-06 | Which Malaysian methods supported at launch? | **Only** generic `balance × annual/12` approximation exists |
| D-07 | Budget below total minimums? | **Unhandled** — engine pays minimums regardless; can run to 600-month cap with growing balances |
| D-08 | Couple Mode in current paid product? | **Implemented & shipped** as Pro feature (invite flow live on `main`) |
| D-09 | Lifetime RM80 / first 100 active? | **RM80 offer live** on pricing; **first-100 cap not enforced** |
| D-10 | Which Pro features implemented? | Unlimited debts ✅ · CSV ✅ · print-PDF ✅ · couple ✅ · digest ✅ (but pro-status filter excludes lifetime) · milestones ⚠️ partial · custom categories ✅ · priority support ❌ (contact form only) |
| D-11 | Planner in current product? | **No** — schema + RLS only; zero planner UI/API |
| D-12 | Export formats supported? | **CSV (3 variants) + browser print-to-PDF**; no XLSX, no server-side export |
| D-13 | Public calculator without registration? | **Yes but limited** — single-debt interest widget on landing; no full payoff plan pre-signup |
| D-14 | Couple sharing permissions? | **All-or-nothing full read** of partner's debts; no granular control |

## 4. Recommended action sequence (aligns with Blueprint §21 Stage 0–1)

1. **Fix critical billing bugs before any other work:** H1 (success-page `free` default + session ownership), H2 (sync endpoint), H3 (couple entitlement overwrite), H4 (`cancelled` debt-limit trigger), duplicate payment emails.
2. **Calculation trust (Stage 1):** H5 excess-fund rollover, H6 decimal money, cap-hit flag, D-07 rule, missing §6.7 test scenarios, assumptions UI.
3. **Security hardening:** H7 planner RLS `WITH CHECK`, H8 invite token design, rate limits, cross-user RLS tests.
4. **Core journey gaps:** password reset (H11), account deletion process (policy contradiction), full data export, "last updated" + estimate labels on dashboard.
5. **Ops:** CI workflow, Sentry decision, backup/restore verification (H12).
6. **Record owner decisions** D-01…D-14 in `docs/decisions/` before touching affected features; do not start Planner (Stage 4) or expand Couple Mode until D-02/D-08/D-14 are resolved.

---

*Generated by implementation audit against `BEEBAS_BLUEPRINT_V2.md` §19. No production data, billing behaviour, auth, RLS, or financial calculations were modified.*






