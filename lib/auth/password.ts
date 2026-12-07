/**
 * R-25 / AP-19: password policy — matches the signup rule (the signup form
 * uses minLength={8}, so the minimum is 8 characters).
 *
 * "Same as old password" is NOT checked: the reset flow never receives the
 * previous password, so it is not detectable (documented per the plan R-25
 * test list rather than guessed).
 */
export const PASSWORD_MIN_LENGTH = 8

/** Returns an error message, or null when the password is acceptable. */
export function validatePassword(password: string): string | null {
  if (!password) return 'Password is required'
  if (password.length < PASSWORD_MIN_LENGTH) {
    return `Password must be at least ${PASSWORD_MIN_LENGTH} characters`
  }
  return null
}