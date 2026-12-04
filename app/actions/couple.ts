'use server'

import { revalidatePath } from 'next/cache'
import { headers } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import { getAuthUser, isPro } from '@/lib/auth/get-user'
import { getResend, buildCoupleInviteHtml } from '@/lib/email'
import { rateLimit, getClientIp, rateLimitMessage } from '@/lib/security/rate-limit'

function randomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let code = ''
  for (let i = 0; i < 8; i++) code += chars[Math.floor(Math.random() * chars.length)]
  return code
}

// Issue a fresh, unique invite code for a user, clearing any previous pending one.
async function issueInviteCodeForUser(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string
): Promise<string | null> {
  // If there's an existing code (pending or partially used), clear it first.
  const { data: existingUser } = await supabase
    .from('users')
    .select('couple_invite_code')
    .eq('id', userId)
    .single()

  if (existingUser?.couple_invite_code) {
    await supabase.from('users').update({ couple_invite_code: null }).eq('id', userId)
  }

  // Find a unique code (collision rate is negligible, but guard anyway)
  let code = randomCode()
  for (let attempt = 0; attempt < 5; attempt++) {
    const { data } = await supabase.from('users').select('id').eq('couple_invite_code', code).maybeSingle()
    if (!data) break
    code = randomCode()
  }

  const { error } = await supabase.from('users').update({ couple_invite_code: code }).eq('id', userId)
  if (error) return null
  return code
}

export async function generateInviteCode() {
  const user = await getAuthUser()
  if (!isPro(user)) return { error: 'Couple mode requires a Pro plan' }
  if (user.partner_id) return { error: 'You are already linked with a partner' }

  // R-17 (AP-13): create invite, user key, 10 / day (shared with sendCoupleInvite).
  const rl = await rateLimit('createInvite', [user.id])
  if (!rl.ok) return { error: rateLimitMessage(rl.retryAfter) }

  const supabase = await createClient()
  const code = await issueInviteCodeForUser(supabase, user.id)
  if (!code) return { error: 'Failed to generate an invite code' }

  revalidatePath('/dashboard')
  return { code }
}

// Email an invite link to a partner instead of relying on copy-paste sharing.
export async function sendCoupleInvite(email: string) {
  const user = await getAuthUser()
  if (!isPro(user)) return { error: 'Couple mode requires a Pro plan' }
  if (user.partner_id) return { error: 'You are already linked with a partner' }

  // R-17 (AP-13): create invite, user key, 10 / day (shared with generateInviteCode).
  const rl = await rateLimit('createInvite', [user.id])
  if (!rl.ok) return { error: rateLimitMessage(rl.retryAfter) }

  const to = (email ?? '').trim().toLowerCase()
  if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
    return { error: 'Please enter a valid email address.' }
  }
  if (to === user.email) return { error: "You can't invite yourself." }

  const supabase = await createClient()

  // Block sending to someone who is already registered AND already linked in
  // couple mode. This avoids emailing an invite that the recipient could never
  // accept, and avoids creating a dangling invite code. (The check runs before
  // issueInviteCodeForUser / the email send, so nothing is created or emailed.)
  const { data: recipientLinked } = await supabase
    .rpc('couple_invite_blocked_for_email', { target_email: to })

  if (recipientLinked) {
    return { error: 'This person is already linked with a partner.' }
  }

  const code = await issueInviteCodeForUser(supabase, user.id)
  if (!code) return { error: 'Failed to generate an invite code' }

  // Build an absolute public URL for the email recipient.
  const headersList = await headers()
  const origin = `${headersList.get('x-forwarded-proto') ?? 'https'}://${headersList.get('host') ?? 'beebas.my'}`
  const inviteUrl = `${origin}/invite/${code}`

  try {
    const res = await getResend().emails.send({
      from: 'Beebas <admin@beebas.my>',
      to,
      subject: "You're invited to Couple Mode on Beebas 🐝",
      html: buildCoupleInviteHtml({ inviterEmail: user.email, inviteUrl }),
    })
    if (res.error) throw new Error(res.error.message)

    // Resend returns { success: true } as soon as it accepts the email — bounces,
    // blocks and spam-filtering happen later and only appear in the Resend Logs.
    // Log the message id so it can be looked up in the dashboard. (id is a real
    // recipient address; log helper-level detail for defense in depth.)
    console.log('[email] couple invite accepted', {
      id: res.data?.id,
      toHash: `${to.length}@${to.split('@')[1] ?? ''}`,
      url: inviteUrl,
    })
  } catch (err) {
    console.error('[email] sendCoupleInvite failed', err)
    // If sending failed, clear the just-issued code so we don't leave a dangling invite.
    await supabase.from('users').update({ couple_invite_code: null }).eq('id', user.id)
    return { error: 'Failed to send the invite. Please try again.' }
  }

  revalidatePath('/dashboard')
  return { success: true }
}

export async function acceptInvite(code: string) {
  const user = await getAuthUser()

  // R-17 (AP-13): redeem invite, user + IP, 10 / hour, fail-closed.
  const rl = await rateLimit('redeemInvite', [user.id, getClientIp(await headers())])
  if (!rl.ok) return { error: rateLimitMessage(rl.retryAfter) }

  const supabase = await createClient()

  // Resolve the inviter by code (SECURITY DEFINER function).
  const { data: inviterRows } = await supabase
    .rpc('lookup_inviter', { invite_code: code })

  const inviter = inviterRows?.[0] ?? null

  if (!inviter) return { error: 'Invalid or expired invite link' }
  if (inviter.id === user.id) return { error: 'You cannot accept your own invite' }
  if (user.partner_id) return { error: 'You are already linked with a partner' }
  if (inviter.partner_id) return { error: 'This person is already linked with a partner' }

  // Link both users atomically. This is a SECURITY DEFINER function so it can
  // update the inviter's row too (the invitee's own RLS policy cannot).
  const { data: partnerEmail, error } = await supabase
    .rpc('link_couple', { inviter_id: inviter.id })

  if (error) return { error: error.message }

  revalidatePath('/dashboard')
  return { success: true, partnerEmail }
}

export async function leaveCouple() {
  const user = await getAuthUser()
  if (!user.partner_id) return { error: 'You are not in couple mode' }

  const supabase = await createClient()
  const { error } = await supabase.rpc('unlink_couple')
  if (error) return { error: error.message }

  revalidatePath('/dashboard')
  return { success: true }
}
