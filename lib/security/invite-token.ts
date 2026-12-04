/**
 * R-15 (AP-12): Couple invite tokens — generated and hashed server-side.
 *
 * - 32 random bytes (256-bit, ≥ AP-12's 128-bit floor) from Node's CSPRNG,
 *   URL-safe base64 — safe as a path segment (/invite/<token>).
 * - The DB only ever stores sha256 digests (this repo has no pgcrypto, so
 *   hashing happens here and the bytea hex string goes to PostgREST).
 * - Invitee-email binding (owner decision 2026-12-04): email invites store
 *   sha256(lower(trim(email))); copy-link invites have no recipient and
 *   stay unbound (invitee_email_hash NULL).
 * - Tokens are shown/sent ONCE — never persisted in plaintext anywhere.
 */
import { createHash, randomBytes } from 'node:crypto'

/** Legacy 8-char plaintext codes (AP-12: invalidated at cut-over). */
export const LEGACY_CODE_LENGTH = 8

/** Anything ≥20 chars is a new token (tokens are 43-char base64url). */
export const MIN_TOKEN_LENGTH = 20

/** 32 random bytes → 43-char URL-safe base64 string. */
export function generateInviteToken(): string {
  return randomBytes(32).toString('base64url')
}

/** Dispatch helper for /invite/[code]: token path vs legacy code path. */
export function isInviteToken(code: string): boolean {
  return code.length >= MIN_TOKEN_LENGTH
}

/** sha256(token) as a PostgREST bytea hex string ('\\x' + hex). */
export function hashInviteToken(token: string): string {
  return (
    '\\x' + createHash('sha256').update(token, 'utf8').digest('hex')
  )
}

/** sha256 of the normalised invitee email (binding check uses the same form). */
export function hashInviteEmail(email: string): string {
  return (
    '\\x' +
    createHash('sha256')
      .update(email.trim().toLowerCase(), 'utf8')
      .digest('hex')
  )
}