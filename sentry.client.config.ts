import * as Sentry from '@sentry/nextjs'
import { scrubBreadcrumb, scrubEvent } from './lib/monitoring/scrub'

// R-35 (AP-24): client init — everything scrubbed before send.
// NOTE: `sendDefaultPii` no longer exists in @sentry v11 (removed upstream);
// the same guarantee is enforced here — scrubEvent() clears event.user
// (IP + identity) and redacts all body/header/URL data.
// DSN is set per Vercel environment (production / preview are separate).
Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV,
  beforeSend: (event) => scrubEvent(event),
  beforeBreadcrumb: (breadcrumb) => scrubBreadcrumb(breadcrumb),
})