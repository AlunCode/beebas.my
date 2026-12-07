'use server'

import { revalidatePath } from 'next/cache'
import { headers } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import { getAuthUser, isPro } from '@/lib/auth/get-user'
import { getResend, buildCoupleInviteHtml } from '@/lib/email'
import { rateLimit, getClientIp, rateLimitMessage } from '@/lib/security/rate-limit'
import {
  generateInviteToken,
  hashInviteToken,
  hashInviteEmail,
  isInviteToken,
} from '@/lib/security/invite-token'

// R-15 (AP-12): create a hashed, expiring, single-use invite. The plaintext
// token exists only in this response — the DB stores sha256(token). Creating
// revokes any previous unconsumed invite (one active per inviter). Email
// invites pass inviteeEmail → bound to the recipient (owner decision
// 2026-12-04); copy-link invites have no recipient and stay unbound. If an
// email send later fails, the undelivered token simply expires (or is
// revoked by the next create) — 256-bit tokens are unguessable.
async function createInviteForUser(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  inviteeEmail?: string
): Promise<string | null> {
  const token = generateInviteToken()
  const { error } = await supabase.rpc('create_couple_invite', {
    p_inviter: userId,
    p_token_hash: hashInviteToken(token),
    p_invitee_email_hash: inviteeEmail ? hashInviteEmail(inviteeEmail) : undefined,
  })
  if (error) return null
  return token
}

export async function generateInviteCode() {
  const user = await getAuthUser()
  if (!isPro(user)) return { error: 'Couple mode requires a Pro plan' }
  if (user.partner_id) return { error: 'You are already linked with a partner' }

  // R-17 (AP-13): create invite, user key, 10 / day (shared with sendCoupleInvite).
  const rl = await rateLimit('createInvite', [user.id])
  if (!rl.ok) return { error: rateLimitMessage(rl.retryAfter) }

  const supabase = await createClient()
  const code = await createInviteForUser(supabase, user.id)
  if (!code) return { error: 'Failed to generate an invite code' }

  revalidatePath('/dashboard')
  // Shown ONCE — never persisted in plaintext anywhere (R-15).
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

  const token = await createInviteForUser(supabase, user.id, to)
  if (!token) return { error: 'Failed to generate an invite code' }

  // Build an absolute public URL for the email recipient.
  const headersList = await headers()
  const origin = `${headersList.get('x-forwarded-proto') ?? 'https'}://${headersList.get('host') ?? 'beebas.my'}`
  const inviteUrl = `${origin}/invite/${token}`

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
    // R-15: the undelivered token expires in 7 days (or is revoked by the
    // next create) — 256-bit tokens are unguessable; there is no plaintext
    // column left to clear.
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

  // R-15: new tokens go through the atomic token RPC — it performs every
  // check (expiry / consumed / revoked / email binding / link state) and
  // marks the invite consumed in one transaction. Generic errors only.
  if (isInviteToken(code)) {
    const { data: partnerEmail, error } = await supabase.rpc('link_couple', {
      p_token_hash: hashInviteToken(code),
      p_caller_email_hash: hashInviteEmail(user.email ?? ''),
    })
    if (error) return { error: error.message }
    revalidatePath('/dashboard')
    return { success: true, partnerEmail }
  }

  // Legacy 8-char path — safety net during cut-over (AP-12 already
  // invalidated stored codes; this branch dies with the contract migration).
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

// R-16 (Blueprint §8.1): the inviter can revoke their pending invite. Writes
// an invite_revoked audit row inside the SECURITY DEFINER RPC.
export async function revokeInvite() {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('revoke_couple_invite')
  if (error) return { error: error.message }

  revalidatePath('/dashboard')
  return { success: true, revoked: data === true }
}
