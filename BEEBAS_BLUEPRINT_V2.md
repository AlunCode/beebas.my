# BeeBas --- Product & Technical Blueprint V2

**Document status:** Draft for implementation review\
**Product:** BeeBas\
**Domain:** `beebas.my`\
**Positioning:** Malaysia-first debt payoff planning and tracking\
**Tagline:** Know your debts. Choose your strategy. See your path to
debt-free.

------------------------------------------------------------------------

## 1. Document authority

This document is the proposed single source of truth for BeeBas V2. It
replaces the previous BeeBas blueprint after the owner reviews and
approves it.

### 1.1 Authority rules

-   This document describes the intended product and technical
    direction.
-   Existing implementation is not assumed to match this document. Any
    uncertain implementation status is marked
    `VERIFY_EXISTING_IMPLEMENTATION`.
-   Items marked `OPEN_DECISION` must be decided before the related
    feature is implemented or materially changed.
-   Items marked `FUTURE` are not part of the current MVP unless
    explicitly promoted.
-   Do not silently invent requirements, pricing, financial formulas,
    legal claims, or schema behaviour.
-   If implementation and this document conflict, stop and report the
    conflict before making destructive changes.
-   Update this document when an approved product or architecture
    decision changes.

### 1.2 Status vocabulary

  -----------------------------------------------------------------------
  Status                              Meaning
  ----------------------------------- -----------------------------------
  `CURRENT_TARGET`                    Intended current product behaviour

  `VERIFY_EXISTING_IMPLEMENTATION`    Inspect the codebase and report
                                      actual status

  `OPEN_DECISION`                     Owner decision required

  `FUTURE`                            Explicitly outside current delivery
                                      scope

  `DEPRECATED`                        Do not implement; retained only for
                                      migration context
  -----------------------------------------------------------------------

### 1.3 Agent working rules

Before changing code: 1. Read this document and the repository's
`AGENTS.md`, `CLAUDE.md`, and other applicable agent instructions. 2.
Inspect the current implementation, migrations, tests, environment
configuration, and deployment setup. 3. Produce a short gap report:
implemented, partially implemented, missing, contradictory, and risky.
4. Do not rewrite working systems simply to match a preferred pattern.
5. Do not change production data, billing behaviour, authentication,
RLS, or financial calculations without tests and an explicit migration
plan. 6. For financial calculations, show formulas, assumptions, edge
cases, and test cases. 7. Keep changes scoped. Do not implement future
roadmap items opportunistically.

------------------------------------------------------------------------

## 2. Product vision

BeeBas helps people understand and manage repayment of their debts. A
user enters their debts and repayment budget, compares payoff
strategies, and tracks progress toward an estimated debt-free date.

BeeBas is a planning and tracking tool, not a lender, credit provider,
debt collection service, or substitute for regulated financial advice.

### 2.1 Core user promise

A user should be able to answer: - What debts do I currently have? - How
much do I need to pay at minimum? - Which debt should I prioritise? -
What happens if I add extra repayment each month? - How much interest
might I pay under different strategies? - When could I become debt-free
under the assumptions entered? - Am I making progress?

### 2.2 Product principles

1.  **Clarity over complexity:** explain the calculation and assumptions
    in plain language.
2.  **Trust over growth tricks:** never imply a calculated date or
    saving is guaranteed.
3.  **Malaysia-first:** support RM, Bahasa Melayu and English, and
    familiar Malaysian debt categories.
4.  **Manual entry is acceptable when the value is clear:** do not imply
    automatic bank connectivity exists.
5.  **Mobile-friendly first:** the core experience must work well on a
    phone browser.
6.  **Privacy by default:** financial data is sensitive and must not be
    exposed across users, couples, or planners.
7.  **Focused product:** debt payoff is the core. Do not turn the MVP
    into a complete personal-finance suite.
8.  **Transparent monetisation:** users must understand Free, Pro,
    Planner, trial, and cancellation limits.

### 2.3 Out of scope for the core product

Unless separately approved: - Bank account aggregation or automatic bank
transaction import. - Loan applications, refinancing, debt
consolidation, or credit broking. - Payment processing to creditors. -
Credit score calculation or credit bureau access. - Guaranteed interest
savings or guaranteed debt-free dates. - Personalised regulated
investment, insurance, or legal advice. - Full accounting, budgeting,
net-worth, or wealth-management suite. - Native iOS/Android applications
before responsive web usage is validated.

------------------------------------------------------------------------

## 3. Target customers and use cases

### 3.1 Individual users --- primary segment

People who have one or more debts and want a clear repayment plan.

Potential debt categories: - Credit card - Personal financing / personal
loan - Car / hire-purchase financing - Home financing - PTPTN /
education financing - BNPL - Cooperative financing - AEON or other
consumer financing - Family or informal debt - Other / custom debt

Categories are labels for organisation. A category alone must not
determine the calculation method or interest model.

### 3.2 Financial planners --- secondary segment

Financial planners or advisers who need to organise debt information for
multiple clients and prepare repayment-plan reports.

This is a separate customer workflow and entitlement. Planner
functionality must not be assumed to be legally or commercially
equivalent to individual self-service planning. Validate willingness to
pay and actual workflow with planners before expanding the module.

### 3.3 Couple / family users

Two consenting users may choose to share debt-planning information.
Sharing must be explicit, revocable, and clearly explained. Each
person's paid subscription must remain independent of relationship
status.

### 3.4 Jobs to be done

-   "I want to see all my debts in one place."
-   "I want to compare snowball and avalanche."
-   "I want to know how much extra I should pay."
-   "I want to see how changing my monthly budget affects my payoff
    plan."
-   "I want to track payments and see whether my balances are reducing."
-   "As a planner, I want to prepare a clear debt repayment report for a
    client."

------------------------------------------------------------------------

## 4. Product scope and release boundaries

### 4.1 Core MVP

The minimum useful individual product should include:

1.  Account registration, login, email verification and password reset.
2.  Onboarding that explains manual debt entry.
3.  Create, view, edit and delete debts.
4.  Store debt balance, minimum payment, interest information and debt
    type.
5.  Snowball and avalanche strategies.
6.  Monthly repayment budget / extra repayment input.
7.  Payoff schedule and estimated debt-free date.
8.  Estimated interest comparison between strategies.
9.  Extra-payment scenario/simulator.
10. Progress dashboard.
11. Free plan limit and Pro entitlement enforcement.
12. Responsive mobile web experience.
13. Clear calculation assumptions and disclaimer.
14. User data export and account deletion process.

### 4.2 Existing features to verify

The original product specification described the following. Inspect the
repository and classify each as implemented, partial, missing, or
obsolete:

-   Public debt payoff calculator.
-   Free account limited to three debts.
-   Pro unlimited debts.
-   Snowball and avalanche.
-   Payoff timeline.
-   Extra payment simulator.
-   Debt-free date and interest comparison.
-   PDF print-to-PDF report.
-   CSV/Excel export.
-   Monthly email digest.
-   Milestone badges.
-   Custom debt categories.
-   Couple / family mode.
-   Financial Planner client management.
-   Planner-specific payoff plans and PDF reports.
-   Blog content in English and Bahasa Melayu.
-   Automated blog draft pull requests.

Do not describe a feature as live until verified in code and production
configuration.

### 4.3 Later phases

**Phase 2 --- Retention and trust** - Better payment history and balance
reconciliation. - Monthly digest, if users opt in. - Milestones and
progress summaries. - Improved export and printable reports. - Better
education around Malaysian debt types.

**Phase 3 --- Planner workflow** - Planner account and subscription. -
Client records and consent. - Client-specific debt plans. - PDF report
generation. - Client access, export and deletion workflows. - Audit
trail for access to client data.

**Phase 4 --- Couple / family sharing** - Invitation and acceptance
flow. - Explicit shared-data permissions. - Leave/unlink flow. -
Entitlement preservation. - Access and audit history.

**Future / validate first** - PWA enhancements or native mobile apps. -
Financial health indicators. - Cash-flow planning and budgeting. -
Net-worth tracking. - AI-assisted explanations or recommendations. -
White-label planner portal. - EPF, insurance, or investment features.

These future ideas must not delay delivery of the core debt payoff
experience.

------------------------------------------------------------------------

## 5. User journeys and UX requirements

### 5.1 Individual onboarding

1.  User lands on the public calculator or product page.
2.  User can try a limited calculator without creating an account, if
    this is already supported and technically safe.
3.  User creates an account and verifies email.
4.  User is guided to add their first debt.
5.  User is shown what information is required and where to find it on a
    statement.
6.  User adds remaining debts and monthly repayment budget.
7.  BeeBas generates a plan and explains assumptions.
8.  User can compare snowball and avalanche.
9.  User sees which debt is prioritised and why.
10. User is prompted to track actual payments and update balances.

Do not force a user to subscribe before they have experienced the core
calculation value.

### 5.2 Debt entry UX

For each debt, explain: - Debt name / provider label. - Debt category. -
Current outstanding balance. - Minimum monthly payment. - Interest /
profit rate. - Rate type and calculation method, where supported. -
Payment due date, if used by reminders or schedule. - Notes (optional).

Do not request identity-card numbers, full account numbers, banking
passwords, or unnecessary creditor credentials.

### 5.3 Dashboard

The dashboard should make these visible without overwhelming the user: -
Total outstanding balance. - Total minimum monthly payment. - Monthly
repayment budget. - Estimated debt-free month/date. - Current selected
strategy. - Priority debt. - Progress since last update. - Estimated
interest under the selected plan. - Clear indication of when data was
last updated.

Every estimate must be labelled as an estimate and linked to its
assumptions.

### 5.4 Accessibility and localisation

-   Responsive layouts for small mobile screens, tablet and desktop.
-   Keyboard-accessible forms and controls.
-   Proper labels, validation messages and focus states.
-   Use clear Malay and English wording; avoid unexplained financial
    jargon.
-   Display currency consistently as RM / MYR.
-   Dates and timezone should use `Asia/Kuala_Lumpur` for
    Malaysia-facing experiences.
-   Store timestamps consistently (UTC where appropriate) and convert
    for display.

------------------------------------------------------------------------

## 6. Debt calculation engine

The calculation engine is a critical product asset. It must be
deterministic, independently testable, and separated from UI and
persistence.

### 6.1 Existing baseline algorithm to verify

The previous implementation description states: - Sort debts by smallest
balance for snowball. - Sort debts by highest interest rate for
avalanche. - Calculate monthly interest as
`balance × annual_rate / 12`. - Pay minimum payments to all debts. -
Apply remaining repayment budget to the priority debt. - Roll a cleared
debt's minimum payment into the available amount for the next debt. -
Stop when all debts are paid or after a maximum of 600 months. - Compare
the selected strategy with a minimum-payment-only baseline.

Treat this as the legacy baseline, not a universally accurate model for
every Malaysian financing product.

### 6.2 Required calculation inputs

At minimum: - Current outstanding balance. - Minimum required payment. -
Annual interest/profit rate. - Monthly repayment budget or extra
repayment amount. - Strategy (snowball or avalanche). - Currency. -
Calculation start date or month.

Where the user selects a supported product-specific method, additional
inputs may be required, such as: - Flat rate vs reducing balance. -
Effective interest rate (EIR) vs nominal rate. - Compounding/payment
frequency. - Fees or charges included in balance. - Fixed instalment or
minimum-payment formula. - Promotional rate expiry. - Interest-free /
grace period. - Balloon or final payment.

### 6.3 Accuracy and transparency

A generic monthly interest formula is only an approximation. Malaysian
credit cards, personal loans, hire-purchase financing, home financing,
PTPTN/ujrah and BNPL may use different rules, rates, fees, schedules,
rebates or settlement calculations.

Therefore: 1. Do not claim that all debt types are modelled exactly. 2.
Make the supported calculation method explicit for each debt. 3. If a
debt type is only approximated, label it clearly. 4. Do not compare
strategies using incompatible assumptions without warning. 5. Avoid
showing false precision. Prefer month-level estimates if exact dates are
not justified. 6. Explain that actual creditor statements and settlement
amounts take precedence. 7. Do not invent product-specific Malaysian
finance formulas. Research and approve them before implementation.

### 6.4 Payment allocation rules

The engine must define: - Whether minimum payments are paid before extra
payments. - How a debt's minimum is handled in the month it becomes
fully paid. - How excess funds are rolled to the next debt. - What
happens if the repayment budget is below the sum of minimum payments. -
What happens if a minimum payment exceeds the remaining balance. - How
rounding is handled. - How fees and interest are applied relative to
payments. - How the engine handles zero-interest debts. - How the engine
handles invalid or missing rates. - How it handles a debt with no
minimum payment. - How it handles a negative amortisation scenario.

`OPEN_DECISION`: confirm the exact monthly payment order and treatment
of minimum-payment shortfall before claiming the schedule is an
actionable repayment instruction.

### 6.5 Monetary precision

-   Use decimal-safe arithmetic in the calculation engine.
-   Never use binary floating-point for persisted monetary amounts.
-   Persist money in integer minor units (sen) where practical.
-   Define rate precision and rounding rules.
-   Apply rounding at a documented point in the calculation.
-   Add tests for RM0.01, RM0.05, large balances, and fractional
    interest results.

### 6.6 Engine output

A calculation result should contain: - Strategy. - Input
snapshot/version. - Monthly schedule. - Payment allocated to each debt
per period. - Interest and principal portions, where supported. -
Remaining balance per debt. - Total estimated interest. - Total
repayment amount. - Estimated payoff month/date. - Warnings and
assumptions. - Whether the calculation reached the 600-month safety
limit. - A reproducible calculation version identifier.

### 6.7 Required test scenarios

-   One debt, no extra payment.
-   Multiple debts with equal balances.
-   Equal interest rates.
-   Snowball ordering.
-   Avalanche ordering.
-   Extra payment clears a debt mid-period.
-   Rollover of cleared debt's minimum.
-   Repayment budget below total minimums.
-   Zero interest.
-   Very high rate.
-   Zero balance.
-   Invalid negative balance/rate/payment.
-   Rounding edge cases.
-   600-month limit.
-   Strategy comparison with identical inputs.
-   Regression tests using approved reference examples.

All calculation changes require unit tests and review of before/after
outputs.

------------------------------------------------------------------------

## 7. Plans, pricing and entitlements

Pricing below is the current proposed commercial model from the previous
specification. It is not independently validated market pricing.

### 7.1 Individual plans

  ------------------------------------------------------------------------
  Plan                                Proposed price Proposed limits /
                                                     features
  --------------------- ---------------------------- ---------------------
  Free                                           RM0 Up to 3 debts; core
                                                     snowball/avalanche,
                                                     payoff estimate and
                                                     simulator

  Pro Monthly                             RM19/month Unlimited debts and
                                                     Pro features

  Pro Annual                              RM149/year Pro features; annual
                                                     billing

  Lifetime                             RM80 one-time Pro entitlement for
                                                     qualifying early
                                                     customers; first 100
                                                     only if the offer is
                                                     still active
  ------------------------------------------------------------------------

Original specification proposed a 14-day Pro trial without a card.
Verify whether the current Stripe configuration supports the intended
trial and whether the trial is still commercially desired.

### 7.2 Planner plans

  Plan                Proposed price Proposed limit
  ----------------- ---------------- ---------------------------------------
  Planner Monthly         RM49/month `OPEN_DECISION`: confirm client limit
  Planner Annual          RM468/year Same entitlement as monthly

The previous specification conflicts between 20 and 50 clients. Do not
implement either limit until the owner confirms one. The price and limit
should be validated with actual planners.

### 7.3 Pro feature list to verify

-   Unlimited debts.
-   CSV/Excel export.
-   Printable / PDF report.
-   Couple/family mode (subject to separate entitlement design).
-   Monthly email digest.
-   Milestone badges.
-   Custom debt categories.
-   Priority support.

Do not assume all listed features are currently implemented or should
remain paid features. Verify and decide.

### 7.4 Entitlement architecture

Do not use one overloaded `subscription_status` field as the sole source
of access control.

Separate: 1. **Billing state:** Stripe subscription lifecycle,
invoice/payment state, trial state, cancellation and renewal. 2.
**Product entitlement:** what the user is allowed to access now. 3.
**Entitlement source:** individual paid plan, lifetime purchase, planner
plan, or family-shared grant. 4. **Effective limits:** debt limit,
client limit, export access, and other feature flags.

Suggested conceptual model:

-   `billing_customers`
-   `billing_subscriptions`
-   `billing_events`
-   `entitlements`
-   `entitlement_grants`
-   `plan_definitions` or server-side plan configuration

Exact schema is subject to repository audit and migration design.

### 7.5 Stripe lifecycle requirements

Verify and test: - Checkout session creation on the server. - Customer
mapping to the authenticated user. - Webhook signature verification. -
Idempotent webhook handling. - Trial start and end. - Payment success
and failure. - Subscription update. - Cancellation at period end. -
Immediate cancellation, if supported. - Refunds and chargebacks. -
Annual renewal. - Lifetime one-time purchase. - Planner
upgrade/downgrade. - Customer portal access. - Webhook retries and event
ordering.

Never grant paid access solely because the browser redirects to a
success URL. Entitlement must be updated from trusted server-side
billing events or a verified server-side reconciliation process.

### 7.6 Cancellation and downgrade

Proposed behaviour: - Retain the user's data after cancellation. -
Revert access to Free when the paid entitlement expires. - If a user has
more than three debts, keep existing records visible. - Permit viewing
and deletion. - Define whether editing existing debts remains allowed. -
Block creation beyond the Free limit. - Resubscription restores the
relevant paid access.

`OPEN_DECISION`: confirm whether a cancelled user can edit existing
debts and whether historical exports remain available.

------------------------------------------------------------------------

## 8. Couple / family sharing

This feature requires explicit privacy and entitlement design before
implementation.

### 8.1 Required behaviour

-   An eligible Pro user can invite another BeeBas account.
-   Invitee must accept before data is shared.
-   Both users see a clear explanation of which information will be
    shared.
-   The owner can revoke access.
-   Either member can leave the shared arrangement.
-   Access is removed promptly after unlinking.
-   Audit records are kept for invitation, acceptance, revocation and
    unlinking.

### 8.2 Entitlement rules

Do not overwrite a user's paid subscription or paid entitlement with a
family-granted entitlement.

A user may have multiple entitlement sources. For example: - Their own
paid Pro subscription. - A lifetime Pro purchase. - A temporary Pro
grant from a partner.

When the family relationship ends, remove only the family grant.
Preserve any independently purchased entitlement.

### 8.3 Security requirements

-   Use random, single-use, expiring invitation tokens.
-   Store only a secure hash of invitation tokens where possible.
-   Rate-limit invitation creation and redemption.
-   Require authentication to accept.
-   Prevent an account from joining multiple conflicting groups unless
    explicitly supported.
-   Enforce sharing permissions in database policies and server-side
    checks, not just UI.
-   Do not expose one partner's data after unlinking.

`VERIFY_EXISTING_IMPLEMENTATION`: inspect current invite-code design,
token expiry, single-use enforcement, RLS, and entitlement handling.

------------------------------------------------------------------------

## 9. Financial Planner module

### 9.1 Scope

Planner features should support: - Planner account and profile. - Client
list. - Create/update/archive client records. - Record client debts with
client consent. - Generate client-specific payoff scenarios. - Compare
snowball and avalanche. - Generate and export a report. - Track when a
planner accessed or changed client data.

### 9.2 Client ownership and access

-   A client record belongs to one planner account or organisation, as
    defined by the final schema.
-   Planner A must never access Planner B's clients.
-   Individual users must not see planner-managed client data unless an
    explicit client portal is later approved.
-   Do not use client email as an authentication or authorisation
    mechanism.
-   Provide a process to correct, export and delete client data.
-   Define retention after a planner cancels.

### 9.3 Consent and professional boundaries

-   Make clear who entered the information.
-   Record client consent where required.
-   Do not represent BeeBas as certifying the planner's advice.
-   Reports must show calculation assumptions and a planning-tool
    disclaimer.
-   Validate the actual needs and willingness to pay of planners before
    investing heavily in this module.

### 9.4 Pricing decision

`OPEN_DECISION`: confirm whether the initial limit is 20 or 50 clients.
Do not silently pick one.

------------------------------------------------------------------------

## 10. Data model --- conceptual target

The exact schema must be reconciled against existing Supabase
migrations. This section defines entities and relationships, not a
command to recreate the database.

### 10.1 Core entities

**profiles / users** - `id` references the authentication user. -
Display name and locale. - Timezone preference. - Created/updated
timestamps. - Account lifecycle state.

**debts** - `id` - `owner_user_id` - Optional `planner_id` / `client_id`
association only if planner architecture requires it. - Name and
category. - Current balance in minor units. - Original balance, if
useful and clearly defined. - Annual rate and rate type. - Minimum
payment in minor units. - Payment due day/date, if used. - Calculation
method. - Notes. - Created/updated/archived timestamps.

**payments** - `id` - Debt reference. - Owner / tenant reference. -
Amount in minor units. - Payment date. - Optional allocation details. -
Source (`manual`, `imported`, or system-generated only if supported). -
Created timestamp.

**calculation_runs** - `id` - Owner. - Strategy. - Input snapshot or
immutable reference. - Engine version. - Output summary. - Created
timestamp.

**calculation_periods / allocations** - Calculation run. - Period. -
Debt. - Starting balance. - Interest. - Minimum allocation. - Extra
allocation. - Ending balance.

**milestones** - Owner. - Milestone type. - Achieved date. - Relevant
calculation or balance snapshot.

**billing tables** - Customer, subscription, events, entitlement grants,
and plan configuration as described above.

**planner tables** - Planner profile/organisation. - Clients. - Client
consent. - Planner-client access relationship. - Audit events.

**sharing tables** - Household / sharing group. - Membership. -
Invitation. - Consent / permissions. - Entitlement grant, if applicable.

### 10.2 Important schema rules

-   Use UUID primary keys unless the existing project has a justified
    convention.
-   Use foreign keys and appropriate indexes.
-   Use `numeric` or integer minor units for money; do not use
    floating-point monetary columns.
-   Store interest rate precision appropriately.
-   Add `created_at` and `updated_at` where relevant.
-   Use soft deletion only where there is a clear retention and privacy
    reason.
-   Avoid duplicate copies of the same `debts`, `payments`, or
    `milestones` definitions.
-   Ensure planner-managed records have explicit ownership boundaries.
-   Do not make a shared `client_id` nullable relationship the only
    security boundary.
-   Keep a migration history and never edit an already-applied migration
    in place.

### 10.3 Payment and balance semantics

`OPEN_DECISION`: the existing specification does not fully define
whether adding a payment automatically changes the debt's current
balance.

Choose and document one consistent model: - **Manual balance model:**
user records payments and separately updates the current balance; or -
**Ledger model:** payments and interest entries drive a calculated
balance.

Do not mix both models without clear reconciliation rules. If using a
ledger, define opening balance, effective dates, interest postings,
adjustments, reversals and statement reconciliation.

------------------------------------------------------------------------

## 11. Security, privacy and data governance

Financial information must be treated as sensitive.

### 11.1 Authentication

Existing intended stack: - Supabase Auth. - Email/password. - Email
verification. - Password reset. - SSR-safe session handling. - PKCE-safe
confirmation flow.

`VERIFY_EXISTING_IMPLEMENTATION`: inspect current auth helpers, session
refresh, cookie configuration and route protection.

### 11.2 Row Level Security

-   Enable RLS on every user-data table.
-   Default deny.
-   Policies must use authenticated identity and explicit ownership
    relationships.
-   Planner/client access must be separately modelled and tested.
-   Couple sharing must use explicit membership and permission checks.
-   Never rely on hidden UI elements for access control.
-   Do not expose service-role keys to the browser.
-   Test cross-user access attempts, including guessed UUIDs and direct
    API calls.

### 11.3 Application security

-   Validate all input server-side.
-   Apply rate limits to authentication, invitation, export and public
    calculator endpoints.
-   Verify Stripe webhook signatures.
-   Protect against IDOR, CSRF where applicable, XSS and injection.
-   Avoid logging balances, debt names, client details, tokens or
    payment information unnecessarily.
-   Keep secrets in deployment environment configuration.
-   Use least-privilege access for cron and admin jobs.
-   Review dependencies and apply security updates.

### 11.4 Privacy requirements

Publish clear policies covering: - What financial data is collected. -
Why it is collected. - Who can access it. - How couple and planner
sharing works. - Retention and deletion. - Export. - Third-party
processors. - Email and analytics. - User rights and contact route.

Do not claim regulatory compliance without a proper legal and technical
review. Obtain appropriate Malaysian privacy/legal advice before launch
and when processing arrangements change.

### 11.5 Backup and recovery

-   Confirm Supabase backup and point-in-time recovery availability for
    the selected plan.
-   Document backup retention.
-   Test restoration, not just backup creation.
-   Define recovery objectives appropriate to a small SaaS.
-   Keep migration and deployment rollback procedures.

------------------------------------------------------------------------

## 12. Technical architecture

### 12.1 Existing intended stack

Preserve this stack unless an audit demonstrates a concrete reason to
change it:

  -----------------------------------------------------------------------
  Layer                               Intended technology
  ----------------------------------- -----------------------------------
  Web framework                       Next.js 16.2.4 App Router

  UI                                  React 19

  Language                            TypeScript

  Styling                             Tailwind CSS v4

  Components                          shadcn/ui using Base UI

  Database                            Supabase PostgreSQL

  Authentication                      Supabase Auth

  Server/database access              Supabase client and server-side
                                      access patterns

  Billing                             Stripe Checkout, Billing Portal and
                                      webhooks

  Email                               Resend

  Charts                              Recharts

  Hosting                             Vercel

  Scheduled jobs                      Vercel Cron or current verified
                                      scheduler

  Error monitoring                    Sentry planned; verify
                                      implementation
  -----------------------------------------------------------------------

Version numbers are historical target versions from the prior blueprint.
Check `package.json`, lockfile and deployment configuration before
upgrading or pinning versions.

### 12.2 Next.js implementation conventions

-   Use App Router conventions.
-   Treat `searchParams` and other async request APIs according to the
    installed Next.js version.
-   The previous blueprint notes `middleware.ts` is deprecated in favour
    of `proxy.ts` for its target Next.js 16 version; verify against the
    actual installed release and official docs before changing.
-   Keep server-only secrets and privileged Supabase clients out of
    client bundles.
-   Use server components by default; add client components only when
    interaction requires them.
-   Keep data access and business rules out of presentation components.
-   Validate request payloads with a consistent schema library if
    already adopted.
-   Use Base UI-compatible shadcn patterns; do not assume Radix-only
    APIs such as `asChild` are supported.
-   Verify component APIs against the actual installed shadcn/Base UI
    version.

### 12.3 Suggested application boundaries

Conceptual modules: - `auth` - `debts` - `calculator` - `payments` -
`progress` - `billing` - `planner` - `sharing` - `notifications` -
`content`

The exact folder structure should follow the existing repository if it
is coherent. Do not reorganise the entire codebase solely to match these
labels.

### 12.4 Calculation engine boundary

The calculation engine should be a pure domain module: - No direct
database calls. - No browser APIs. - No Stripe calls. - No dependence on
React or Next.js. - Deterministic inputs and outputs. - Versioned
behaviour. - Comprehensive unit tests.

### 12.5 API and server actions

-   Enforce authentication and authorisation on every protected
    operation.
-   Validate inputs at the server boundary.
-   Return predictable error shapes.
-   Avoid trusting user-supplied owner IDs.
-   Derive user identity from the authenticated session.
-   Apply idempotency where duplicate requests could create billing,
    payment or invitation side effects.

------------------------------------------------------------------------

## 13. Billing, email and scheduled automation

### 13.1 Email

Resend is the intended email provider. Verify current implementation.

Potential email types: - Email verification / password reset (auth
provider may handle these). - Welcome / onboarding. - Trial ending. -
Payment or subscription status. - Optional monthly progress digest. -
Planner-related notifications, if approved.

Requirements: - Explicit opt-in for non-essential digest emails. -
Unsubscribe controls where applicable. - Avoid sensitive debt details in
email subject lines. - Do not send financial summaries to an unverified
or incorrect address.

### 13.2 Monthly digest

If retained: - User must be able to enable/disable it. - Use the user's
configured timezone or Malaysia timezone by default. - Avoid duplicate
sends. - Record send status and retry safely. - Include only information
appropriate for email. - Do not send if the user has deleted or disabled
the account.

### 13.3 Blog automation

**STATUS (2026-12-08, owner-confirmed — R-38): NOT IMPLEMENTED anywhere.**
The biweekly workflow below does not exist in this repository
(`.github/workflows/` contains only the CI workflow) nor in any other repo
the owner is aware of. It was deliberately **not built** by the remediation
plan (record: `docs/remediation/verification-log.md`, R-38 addendum). If it
is ever built, it must only open pull requests — human review and approval
remain mandatory before publication (step 7 and the fact-check list below).

The previous blueprint describes a GitHub Actions workflow every two
weeks: 1. Select a topic from a JSON topic bank. 2. Generate English
content. 3. Adapt the content into Bahasa Melayu (not merely literal
translation). 4. Draft an article in the 1,500--2,500 word range. 5. Run
proofreading / formatting checks. 6. Open a pull request. 7. Require
human review and approval before publication.

The prior implementation description mentions GPT-4o-mini API. Verify
current model, cost and API compatibility rather than hard-coding a
model assumption.

Financial content must receive human fact-checking before publication: -
Rates and fees. - Malaysian debt product terms. - Regulations and tax
references. - Government programme details. - Creditor policies. -
Calculation examples. - External links and citations.

Never automatically publish unreviewed financial claims.

------------------------------------------------------------------------

## 14. Monetisation and growth

### 14.1 Primary monetisation

Subscriptions should be the primary revenue model. Ads should not be
necessary for the product to be viable.

### 14.2 Advertising

The previous specification proposed Google AdSense on public pages and
Free dashboard surfaces.

Before enabling: - Verify current AdSense policies and eligibility. -
Keep ads away from sensitive debt-entry and calculation interactions
where they reduce trust. - Do not allow ad scripts to compromise
performance or privacy. - Clearly distinguish advertising from BeeBas
recommendations. - Test whether ads harm conversion, retention or user
confidence.

`OPEN_DECISION`: whether to show ads inside authenticated Free
dashboards or restrict them to public content pages.

### 14.3 Acquisition channels

Prioritise: - Search content for Malaysian debt and repayment
questions. - Free public calculator as an acquisition tool. -
Educational content in English and Bahasa Melayu. - Partnerships or
referrals with financial educators/planners, subject to appropriate
boundaries. - User referrals only after the product delivers repeat
value.

Avoid spending heavily on paid acquisition until conversion and
retention are measured.

### 14.4 Product metrics

Track privacy-conscious, useful product metrics: -
Visitor-to-calculator-start rate. - Calculator completion rate. -
Registration conversion. - First-debt creation. - First-plan
generation. - Time to first meaningful result. - Weekly/monthly active
users. - Debt-plan revisits. - Payment/balance update frequency. -
Free-to-Pro conversion. - Trial-to-paid conversion, if trial is
retained. - Churn and cancellation reasons. - Planner activation and
client usage. - Support requests and calculation complaints.

Do not collect more personal financial data for analytics than is
necessary.

### 14.5 Validation priorities

Before expanding the roadmap: 1. Observe whether users complete manual
debt entry. 2. Interview users who abandon onboarding. 3. Test whether
users understand the payoff plan. 4. Ask what they would pay for and
why. 5. Validate the RM19 Pro offer with actual users. 6. Interview
financial planners before committing to the Planner module. 7. Measure
repeat usage after the first calculation.

Manual entry is a potential friction point, not proof that the product
cannot work. Test it with real users rather than assuming either
outcome.

------------------------------------------------------------------------

## 15. SEO, content and public pages

### 15.1 Public pages

Potential pages: - Home / product overview. - Free debt payoff
calculator. - How snowball works. - How avalanche works. - Debt category
explainers. - Pricing. - About. - Contact / support. - Privacy policy. -
Terms. - Financial-planning disclaimer. - Blog index and article pages.

### 15.2 SEO requirements

-   Unique title and meta description.
-   Canonical URLs.
-   Sitemap and robots configuration.
-   Structured data only where accurate and appropriate.
-   Fast mobile performance.
-   Accessible semantic HTML.
-   Internal links between calculator, educational content and product
    pages.
-   No fabricated reviews, testimonials, statistics or market claims.

### 15.3 Market claims

The previous blueprint included claims about Malaysian household debt
and a lack of local competitors. Treat these as unverified research
claims. Do not publish them as facts until supported by current
authoritative sources and a dated research note.

------------------------------------------------------------------------

## 16. Operations, quality and deployment

### 16.1 Environments

Maintain separate: - Local development. - Preview / staging. -
Production.

Use separate credentials and data. Never use production financial data
in local development unless properly anonymised and explicitly
authorised.

### 16.2 CI/CD

The previous setup describes GitHub Actions. Verify existing workflows
and include: - Type checking. - Linting. - Unit tests. -
Calculation-engine tests. - Build verification. - Migration
validation. - Security/dependency checks where practical. - Preview
deployment checks.

Production deployment should require successful CI and a reviewed
change.

### 16.3 Monitoring

Use Sentry if already configured or approve an equivalent monitoring
solution.

Monitor: - Application exceptions. - Failed authentication flows. -
Stripe webhook failures. - Failed scheduled jobs. - Database errors. -
Calculation failures. - Latency and availability.

Avoid sending sensitive debt data or authentication secrets to
monitoring tools.

### 16.4 Release checklist

Before a production release: - Confirm migrations are reviewed and
reversible where possible. - Confirm RLS policies and access tests. -
Confirm billing webhook behaviour. - Confirm calculation regression
tests. - Confirm backup and restore status. - Confirm environment
variables. - Confirm error monitoring. - Confirm public legal/privacy
pages. - Confirm mobile responsive checks. - Confirm rollback procedure.

------------------------------------------------------------------------

## 17. Legal, financial and user-facing disclosures

BeeBas provides estimates based on information entered by the user.
Actual balances, interest, fees, minimum payments, settlement amounts
and creditor practices may differ.

User-facing explanations should: - State that calculations are
estimates. - State the debt method and assumptions used. - Encourage
users to verify current balances and terms with creditors. - Avoid
guaranteeing savings or a debt-free date. - Avoid presenting the output
as personalised regulated financial advice. - Explain that BeeBas does
not make payments or negotiate with creditors.

Have Malaysian legal/privacy and financial-services implications
reviewed by qualified professionals. A disclaimer is not a substitute
for compliance.

------------------------------------------------------------------------

## 18. Open decisions register

These decisions must be resolved before the affected feature is treated
as final.

  ----------------------------------------------------------------------------------
  ID                      Decision                Current state
  ----------------------- ----------------------- ----------------------------------
  D-01                    Is the 14-day no-card   `OPEN_DECISION`
                          Pro trial still         
                          required?               

  D-02                    Is the Planner client   `OPEN_DECISION`
                          limit 20 or 50?         

  D-03                    Should users be allowed `OPEN_DECISION`
                          to edit existing debts  
                          after Pro cancellation? 

  D-04                    Should ads appear       `OPEN_DECISION`
                          inside authenticated    
                          Free dashboards?        

  D-05                    Does a payment entry    `OPEN_DECISION`
                          automatically change    
                          the current debt        
                          balance, or is balance  
                          updated separately?     

  D-06                    Which Malaysian debt    `OPEN_DECISION`
                          calculation methods     
                          will be accurately      
                          supported at launch?    

  D-07                    What is the exact rule  `OPEN_DECISION`
                          when the user's monthly 
                          budget is below total   
                          minimum payments?       

  D-08                    Is Couple Mode part of  `OPEN_DECISION`
                          the current paid        
                          product or a later      
                          phase?                  

  D-09                    Is Lifetime RM80 /      `OPEN_DECISION`
                          first 100 customers     
                          still an active offer?  

  D-10                    Which Pro features are  `VERIFY_EXISTING_IMPLEMENTATION`
                          actually implemented    
                          and remain in the paid  
                          plan?                   

  D-11                    Is Planner in the       `VERIFY_EXISTING_IMPLEMENTATION`
                          current product or only 
                          a planned module?       

  D-12                    Which export formats    `VERIFY_EXISTING_IMPLEMENTATION`
                          are implemented and     
                          supported?              

  D-13                    Is the public           `VERIFY_EXISTING_IMPLEMENTATION`
                          calculator available    
                          without registration?   

  D-14                    What exact sharing      `OPEN_DECISION`
                          permissions are         
                          required in Couple      
                          Mode?                   
  ----------------------------------------------------------------------------------

Do not resolve these by guessing. Record the owner's decision and update
the relevant section.

------------------------------------------------------------------------

## 19. Implementation audit checklist

The first engineering task after adopting this blueprint is an audit,
not a rewrite.

### 19.1 Repository audit

-   [ ] Confirm Next.js, React and TypeScript versions.
-   [ ] Inspect `package.json` and lockfile.
-   [ ] Map routes and major modules.
-   [ ] Inspect Supabase client setup.
-   [ ] Inspect migrations and actual schema.
-   [ ] Inspect RLS policies on every user-data table.
-   [ ] Inspect auth flows and session handling.
-   [ ] Inspect Stripe checkout, portal and webhook handlers.
-   [ ] Inspect calculation engine and tests.
-   [ ] Inspect payment/balance update behaviour.
-   [ ] Inspect Couple Mode implementation.
-   [ ] Inspect Planner implementation.
-   [ ] Inspect email and cron jobs.
-   [ ] Inspect blog automation.
-   [ ] Inspect Vercel deployment and environment variables.
-   [ ] Inspect monitoring, backups and recovery.

### 19.2 Audit report format

For each capability, report:

  --------------------------------------------------------------------------
  Capability     Status         Evidence /     Risk or gap    Recommended
                                files                         action
  -------------- -------------- -------------- -------------- --------------
  Example:       Implemented /  File paths and Formula        Add tests /
  avalanche      Partial /      tests          assumption     clarify / no
  engine         Missing                                      change

  --------------------------------------------------------------------------

The report must identify high-risk issues first: 1. Cross-user data
exposure / RLS. 2. Incorrect financial calculations. 3. Incorrect
billing entitlements. 4. Couple Mode access or entitlement leaks. 5.
Planner client data isolation. 6. Data loss / migration risk. 7. Broken
onboarding or core user journey.

------------------------------------------------------------------------

## 20. Acceptance criteria for the core product

The core individual experience is ready for a controlled launch only
when:

1.  A user can register, verify email, sign in and reset password.
2.  A user can create and manage their own debts.
3.  A user cannot access another user's debt records through UI or
    direct API/database requests.
4.  A user can generate a snowball and avalanche plan from documented
    supported assumptions.
5.  Calculation outputs are reproducible and covered by regression
    tests.
6.  The user can understand why a debt is prioritised.
7.  The user can see estimated interest and payoff timing with
    appropriate caveats.
8.  Free limits are enforced server-side.
9.  Pro entitlement is granted and revoked correctly from trusted
    billing state.
10. Stripe webhooks are verified and idempotent.
11. The experience works on common mobile screen sizes.
12. User can export their data or use a documented support process to
    obtain it.
13. User can request account deletion through a documented process.
14. Privacy, terms and calculation disclaimers are published.
15. Backup, monitoring and incident response basics are in place.

Planner and Couple Mode must have their own acceptance criteria and
security tests before public release; they are not automatically covered
by individual MVP readiness.

------------------------------------------------------------------------

## 21. Recommended delivery sequence

### Stage 0 --- Audit and decisions

-   Inspect current implementation.
-   Produce implementation gap report.
-   Resolve high-risk open decisions.
-   Confirm current production status and test coverage.

### Stage 1 --- Core calculation trust

-   Confirm supported debt models.
-   Correct and document calculation rules.
-   Add deterministic tests and regression examples.
-   Make assumptions visible in the UI.

### Stage 2 --- Core individual experience

-   Complete debt entry and payoff plan journey.
-   Improve mobile usability.
-   Verify Free limits and Pro entitlements.
-   Complete export and deletion workflows.

### Stage 3 --- Controlled launch and validation

-   Invite a small group of target users.
-   Observe manual entry completion and repeat usage.
-   Gather calculation feedback.
-   Validate pricing and willingness to pay.
-   Fix onboarding friction before adding major features.

### Stage 4 --- Planner and Couple Mode

-   Prioritise only after validation.
-   Design access control and consent first.
-   Implement entitlement grants independently from subscription
    billing.
-   Complete security tests before release.

### Stage 5 --- Growth and expansion

-   Improve SEO and content.
-   Measure acquisition and conversion.
-   Consider PWA/native app only when usage data justifies it.
-   Reassess future financial-planning features based on customer
    demand.

------------------------------------------------------------------------

## 22. Financial model notes

Previous revenue tables and payment-fee assumptions are not verified
forecasts.

When calculating revenue: - Separate gross revenue from net receipts. -
Include payment gateway fees, refunds, chargebacks and taxes where
applicable. - Include hosting, email, monitoring, support and marketing
costs. - Distinguish MRR from annual cash collected and lifetime
one-time sales. - Do not count lifetime purchases as recurring
revenue. - Do not assume every registered user converts to paid. - Use
actual Stripe reports and accounting records for operating decisions.

Do not make company-structure or tax decisions from simplified
comparisons in an old blueprint. Obtain current advice from a Malaysian
accountant or tax professional.

------------------------------------------------------------------------

## 23. Change management

Every material change to product scope, pricing, calculation behaviour,
billing, data access or architecture should include: - Decision and
reason. - Date and owner approval. - Affected sections. - Migration or
compatibility impact. - Test impact. - User-facing communication impact.

For major changes, add a short decision record under `docs/decisions/`
or the repository's existing equivalent.

Do not silently remove a feature, change a price, alter a calculation
formula, or change data retention behaviour.

------------------------------------------------------------------------

## 24. Final product definition

BeeBas is a standalone, Malaysia-first debt payoff planning and tracking
SaaS.

Its core value is helping individuals understand their debts, compare
repayment strategies, estimate a path to becoming debt-free, and track
progress using transparent assumptions.

The product should earn trust through understandable calculations,
privacy, reliable access control, and a mobile-friendly experience.
Planner and couple/family workflows are valuable extensions, but they
must not compromise the simplicity or security of the core individual
product.

**Build the debt payoff experience users can trust before expanding into
a broader financial platform.**
