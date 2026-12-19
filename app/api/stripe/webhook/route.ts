import { NextRequest, NextResponse } from 'next/server'
import * as Sentry from '@sentry/nextjs'
import { stripe } from '@/lib/stripe'
import { createClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database'
import type Stripe from 'stripe'
import {
  processStripeEvent,
  createSupabaseEventStore,
  createSupabaseUserStore,
} from '@/lib/billing/process-event'

// Use service role to bypass RLS in webhook context
function getAdminClient() {
  return createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

export async function POST(request: NextRequest) {
  const body = await request.text()
  const signature = request.headers.get('stripe-signature')

  if (!signature) {
    console.warn('[webhook] Missing stripe-signature header')
    return NextResponse.json({ error: 'Missing stripe-signature' }, { status: 400 })
  }

  let event: Stripe.Event

  try {
    event = stripe.webhooks.constructEvent(body, signature, process.env.STRIPE_WEBHOOK_SECRET!)
  } catch (err) {
    console.error('[webhook] Signature verification failed:', err)
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 })
  }

  console.log(`[webhook] Received event: ${event.type} (${event.id})`)

  // R-11: claim → process → event log (and the single email path) all live
  // in process-event.ts; the route only verifies the signature and maps the
  // outcome to an HTTP status (500 → Stripe retries).
  const supabase = getAdminClient()
  // R-40 (D-09): wire the lifetime cap to the admin client so the webhook
  // enforces the first-100 cap on confirmation and frees slots on expiry.
  const lifetimeCap = {
    confirm: async (userId: string): Promise<boolean> => {
      const { data, error } = await supabase.rpc('confirm_lifetime_reservation', {
        p_user_id: userId,
      })
      if (error) throw new Error(error.message)
      return data === true
    },
    release: async (userId: string): Promise<void> => {
      const { error } = await supabase.rpc('release_lifetime_reservation', {
        p_user_id: userId,
      })
      if (error) throw new Error(error.message)
    },
  }

  const result = await processStripeEvent(event, {
    store: createSupabaseEventStore(supabase),
    userStore: createSupabaseUserStore(supabase),
    stripe,
    lifetimeCap,
    // R-44 (D-01): customer welcome + trial-ending emails.
    sendWelcomeEmail: async (input) => {
      const { getResend } = await import('@/lib/email')
      await getResend().emails.send({
        from: 'Beebas <noreply@beebas.my>',
        to: input.to,
        subject: `Welcome to Beebas Pro! Your ${input.trialDays}-day trial starts now`,
        html: (await import('@/lib/email')).buildWelcomeHtml({
          to: input.to,
          planName: input.planName,
          trialEndDate: input.trialEndDate,
          trialDays: input.trialDays,
        }),
      })
    },
    sendTrialEndingEmail: async (input) => {
      const { getResend } = await import('@/lib/email')
      await getResend().emails.send({
        from: 'Beebas <noreply@beebas.my>',
        to: input.to,
        subject: `Your Beebas Pro trial ends in ${input.daysLeft} days`,
        html: (await import('@/lib/email')).buildTrialEndingHtml({
          to: input.to,
          planName: input.planName,
          trialEndDate: input.trialEndDate,
          daysLeft: input.daysLeft,
          billingPortalUrl: input.billingPortalUrl,
        }),
      })
    },
  })

  // R-35 (AP-24 / H12): tag webhook processing failures for Sentry —
  // scrubbing in beforeSend keeps the payload free of credentials/PII.
  if (result.outcome === 'failed') {
    Sentry.captureMessage(`stripe webhook failed: ${event.type}`, {
      level: 'error',
      tags: { area: 'stripe-webhook', event_type: event.type },
    })
  }

  return NextResponse.json(
    { received: true, outcome: result.outcome },
    { status: result.httpStatus }
  )
}