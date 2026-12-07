import * as Sentry from '@sentry/nextjs'
import { scrubBreadcrumb, scrubEvent } from './lib/monitoring/scrub'

// R-35 (AP-24): edge runtime init (middleware) — same scrubbing rules.
// v11 removed `sendDefaultPii`; scrubEvent() clears event.user instead.
Sentry.init({
  dsn: process.env.SENTRY_DSN ?? process.env.NEXT_PUBLIC_SENTRY_DSN,
  environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV,
  beforeSend: (event) => scrubEvent(event),
  beforeBreadcrumb: (breadcrumb) => scrubBreadcrumb(breadcrumb),
})