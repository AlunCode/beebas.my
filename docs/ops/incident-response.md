# Incident response (R-36)

**Who:** owner is primary on-call (single-operator product). Escalation:
Stripe Support (payments), Supabase Support (database/auth), Vercel
Support (deploy), Resend (email). Executor runbooks = this file +
`backup-restore.md`.

**Accepted recovery objectives (AP-25):** RPO ≤ 24 h (Free-tier daily
backup), RTO ≤ 4 h.

## 1. First15 minutes — contain

1. Classify: credential exposure / data loss / outage / billing bug.
2. **Credential exposure → rotate first, ask later** (§3).
3. Data loss → `backup-restore.md` §2 (restore into a separate project).
4. Note everything with timestamps (feeds the user notice + post-mortem).

## 2. Disabling features (current mechanisms — no code flags exist yet)

| Feature | Immediate disable (today) | Code kill-switch |
|---|---|---|
| **Signup** | Supabase dashboard → Authentication → Sign In / Providers → Email → turn **off** "Allow new users to sign up" (revert after incident) | `DISABLE_SIGNUP` env flag — **recommended follow-up, needs a new code item** |
| **Checkout** | Stripe dashboard → Product catalogue → deactivate the Pro/Planner prices (checkout sessions then fail); optionally cancel webhooks endpoint | `DISABLE_CHECKOUT` env flag — recommended follow-up |
| **Couple invites** | No instant switch exists: mitigation is low risk (no money moves) — disable via the same follow-up flag `DISABLE_COUPLE`, or deploy a forward-fix that rejects the invite actions | `DISABLE_COUPLE` env flag — recommended follow-up |

These env flags are **documented as required follow-ups** (R-36's file
scope is documentation only — building them belongs to a new plan item).

## 3. Key rotation playbooks (all end with: update Vercel env → redeploy)

| Key | Where | Steps |
|---|---|---|
| **Stripe** secret | Stripe → Developers → API keys | Roll `sk_…` → update `STRIPE_SECRET_KEY` in Vercel → redeploy. If a **webhook secret** leaked: delete the endpoint, recreate, update `STRIPE_WEBHOOK_SECRET` (both sides must match). |
| **Supabase** keys | Settings → API | Regenerating the JWT secret invalidates **all** keys/sessions at once: update `NEXT_PUBLIC_SUPABASE_ANON_KEY` + `SUPABASE_SERVICE_ROLE_KEY` everywhere (Vercel + local `.env`) → redeploy → users re-login. Schedule off-peak. |
| **Resend** | Resend → API keys | Delete + create key → update `RESEND_API_KEY` → redeploy. |
| **Sentry** DSN | Sentry → Project settings | DSN rotate → update `SENTRY_DSN` / `NEXT_PUBLIC_SENTRY_DSN` per Vercel environment. |
| **Vercel** | Vercel → Settings | Rotate if dashboard access suspected; team access review. |

## 4. User notification template

> **Subject:** Important Beebas notice — [what happened] on [date]
>
> Hi [name],
>
> On [date] we detected [incident in plain language — no jargon, no
> speculation]. What happened: … · What data was involved: … · What we did:
> [containment + rotation + restore if any] · What you should do: [reset
> password / nothing / re-login].
>
> We have [added monitoring / restored from backup / disabled the affected
> feature]. Questions: admin@beebas.my.
>
> — The Beebas team

Rules: no blame, no unverified claims (Blueprint §15), send within24 h of
confirmation, keep a copy in the incident log.

## 5. After the incident

- Post-mortem note in the ops log: timeline, root cause, follow-ups.
- If data loss occurred: record actual RPO vs the ≤ 24 h objective and
  whether the Pro/PITR upgrade should be reconsidered (AP-25 revisit).
- Re-enable anything disabled in §2 **explicitly** (checklist item).