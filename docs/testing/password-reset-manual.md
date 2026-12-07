# Password reset — manual end-to-end test (R-25)

Automated coverage: `lib/auth/__tests__/password.test.ts` (policy) and the
existing `safeRedirectPath` suite (R-02) for the confirm-route target. The
flow itself needs a real email inbox, so run this script manually before
release (plan R-25 test list). Requires the owner actions below first.

## Owner prerequisites (Supabase dashboard — not doable from the repo)

1. **Auth → URL configuration → Redirect URLs:** add
   `${NEXT_PUBLIC_APP_URL}/reset-password` (and `${NEXT_PUBLIC_APP_URL}/auth/confirm`
   if not already present) to the allow-list. Without this,
   `resetPasswordForEmail` fails server-side (the user still sees the generic
   message — check server logs).
2. **Authentication → Email Templates → Reset password:** use the
   `{{ .TokenHash }}` link format consistent with the confirm route, i.e. the
   link must hit `/auth/confirm?token_hash=…&type=recovery` (the route
   defaults `next` to `/reset-password` for recovery links).

## Script (staging or production)

1. Request a reset for an **existing** email → email arrives → link opens
   `/reset-password` → set a new password → logging in with the new password
   works, the old one fails.
2. Request a reset for a **non-existent** email → **identical** UI response
   ("If an account exists, we've sent a link…"), no email sent, no timing
   difference beyond network noise.
3. Reuse the same link a second time → rejected (generic confirmation error).
4. Expired link (>1 hour, Supabase default) → friendly error; the page's
   "Request a new link" affordance leads back to `/forgot-password`.
5. 6th request within the hour from the same IP+email → rate-limited message
   (R-17 `forgotPassword`: 5 / hour, fail-closed).
6. A **logged-in** user visiting `/forgot-password` → form still works
   (request proceeds normally).
7. `/reset-password` **without** a recovery session → redirected to
   `/forgot-password` (server-side check).
8. After a successful update → redirected to `/login` with the success
   message; other sessions were signed out (`signOut({ scope: 'others' })`),
   the current browser can log in with the new password.