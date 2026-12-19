# R-42 — BM/EN UI localisation (separate plan)

**Source:** Remediation plan §7 Phase 6, row R-42 ("BM/EN UI localisation"; precondition "Owner approval of an i18n approach"). Gate satisfied by **AP-29** (2026-12-19, approved Option 1: next-intl, `en` default + `ms`, `localePrefix: 'as-needed'`).

**Goal:** Ship Malay (`ms`) UI alongside English (`en`) for the product UI, using next-intl with locale routing, without changing English URLs or any API/auth/database behaviour.

## Scope

In scope:

- All UI routes: marketing (`/`, `/pricing`, `/about`, `/contact`, `/terms`, `/privacy`, `/unsubscribe`), auth (`/login`, `/signup`, `/forgot-password`, `/reset-password`), app (`/dashboard`, `/dashboard/export`), `/checkout/success`, `/invite/[code]`.
- UI strings: headings, labels, buttons, validation/error messages, toasts, nav, empty states, plan/feature labels, pricing display text (prices remain currency-driven).
- Language switcher on localized pages.
- Messages: `messages/en.json`, `messages/ms.json` with key parity.

Out of scope (tracked separately):

- Blog prose/content translation (content work; blog posts already mixed EN/BM).
- Email templates (`lib/email.ts`) — transactional emails stay English for now.
- API route responses, auth error text surfaced from Stripe/Supabase, calculation engine output (numbers/currency unchanged).
- Metadata/SEO per-locale beyond what next-intl provides (hreflang/sitemap tracked as follow-up if needed).

## URL strategy

- `en` default, `localePrefix: 'as-needed'`: English keeps current URLs (`/pricing`); Malay is `/ms/pricing`.
- Internal links use `next-intl/navigation` `Link` (auto-prefixes/switches locale).
- Server actions and redirects are locale-aware (helper + bound locale), including post-login/post-signup targets and the `?redirect=` param.

## Phases

1. **Infrastructure** (this PR): install `next-intl`, `i18n/routing.ts`, `i18n/request.ts`, `middleware.ts`, `app/[locale]/layout.tsx`, messages files, parity test.
2. **Product UI** (next PR): dashboard page + components, auth pages, checkout success, invite, export/print, calculator (dashboard + public), language switcher. All server-action redirects locale-aware.
3. **Marketing UI** (follow-up): home, pricing, about, contact, terms, privacy, unsubscribe; blog routing under `[locale]` with content unchanged (content translation separate).
4. **Follow-ups:** per-locale metadata/hreflang/sitemap; email localisation; blog content translation.

## Status

- **Phase 1 (infrastructure): DONE** — next-intl 4.17.4 (AP-29), `i18n/{routing,request,navigation}`, `proxy.ts` (next-intl rewrite + Supabase refresh + locale cookie), `app/[locale]` root layout, messages catalogs, parity test.
- **Phase 2a (product UI core): DONE in this PR** — auth pages (login/signup/forgot/reset), dashboard shell (banners, heading/plan counts, freshness, limit/upsell/data-export cards), `DebtForm`, `DebtList`, `PayoffCalculator`, locale switcher, locale-aware auth actions/`getAuthUser`/confirm route.
- **Phase 2b (remaining dashboard components): DONE in this PR** — couple mode (with invite-link display/copy), digest settings, edit-debt dialog, record-payment form, onboarding steps, milestone badges/toasts, CSV export menu, ad placeholders, logout button, locale cookie/server split (`locale-server.ts` to keep `next/headers` out of the client bundle).
- **Phase 3 (marketing UI + blog routing): DONE** — home, pricing, about, contact, terms, privacy, unsubscribe, blog listing translated via new `Marketing` namespace (en/ms). Blog post prose left as-is (mixed EN/BM per AP-29).
- **Follow-ups (phase 4):**
  - per-locale metadata/hreflang/sitemap — sitemap DONE (`app/sitemap.ts` emits en + ms variants); hreflang deferred (requires server-side pathname in layout; optional per AP-29).
  - email localisation — out of scope per AP-29 (transactional emails stay English).
  - blog content translation — out of scope per AP-29 (posts stay mixed EN/BM).
  - password-reset link localization — DONE (`requestPasswordReset` redirectTo now uses `localizePath(locale, '/reset-password')`; `/ms/reset-password` renders Malay).

## Acceptance criteria

- `/ms/dashboard` renders Malay UI for an authenticated user; `/dashboard` renders English; switching languages preserves the current page.
- English URLs unchanged (`/pricing` etc.); `/ms/*` serves Malay.
- Login/signup/logout/reset redirects land on the correct locale (no 404s, no language switch on redirect).
- No hardcoded user-facing strings remain in migrated UI (code/identifier strings exempt).
- Messages: en/ms keys identical; no empty `ms` values (parity test).
- `npx tsc --noEmit`, `npm run lint`, `npx vitest run`, `npm run build` green; pgTAP unchanged/green.
- Existing behaviour (auth, billing, dashboard data) verified; no API/schema changes.

## Risks / notes

- Large mechanical migration; keep phases shippable and green.
- `safeRedirectPath` allows internal paths; prefix with the current locale after validation, never before (avoid double-prefixing).
- Middleware must not interfere with Supabase cookie auth (rewrite-only; no cookie mutations).
- If a page cannot be localised safely in a phase, it stays English and is tracked rather than half-translated.