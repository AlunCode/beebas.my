const APP_URL = process.env.NEXT_PUBLIC_APP_URL

/**
 * Normalise an arbitrary redirect target to a safe, same-origin relative path.
 *
 * - Relative paths (`/invite/ABC123`) are returned unchanged.
 * - Same-origin absolute URLs (e.g. from Supabase `{{ .RedirectTo }}`) are
 *   reduced to their path + search.
 * - Anything else (external hosts, `//evil.com`, backslash tricks that
 *   browsers normalise to `//`, `javascript:`, invalid URLs) falls back to
 *   the supplied fallback (default `/dashboard`).
 */
export function safeRedirectPath(
  value: string | null | undefined,
  fallback = '/dashboard'
): string {
  if (typeof value !== 'string' || !value) return fallback

  // Browsers treat `\` as `/` in URLs: `/\evil.com` becomes `//evil.com`
  // (protocol-relative). Reject any backslash outright.
  if (value.includes('\\')) return fallback

  // Reject protocol-relative URLs like //evil.com
  if (value.startsWith('//')) return fallback

  // Internal relative path
  if (value.startsWith('/')) return value

  // Absolute URL — only allow the app's own origin
  try {
    const url = new URL(value, APP_URL)
    if (APP_URL && url.origin === new URL(APP_URL).origin) {
      return url.pathname + url.search
    }
  } catch {
    /* invalid URL — fall through */
  }

  return fallback
}
