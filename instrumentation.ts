import * as Sentry from '@sentry/nextjs'

/**
 * R-35 (AP-24): load the right Sentry init per runtime, and surface
 * unhandled errors from server actions / route handlers (webhook, cron,
 * dashboard actions) via Next's onRequestError hook.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    await import('./sentry.server.config')
  }
  if (process.env.NEXT_RUNTIME === 'edge') {
    await import('./sentry.edge.config')
  }
}

export const onRequestError = Sentry.captureRequestError