/**
 * R-35 (AP-24): Sentry scrubbing — pure and unit-tested. Nothing sensitive
 * leaves the process: credential headers, token URLs, and every request /
 * form / breadcrumb body value (financial data!) are redacted inside
 * beforeSend / beforeBreadcrumb (Blueprint §16.3). The configs also set
 * `sendDefaultPii: false`.
 */

export const REDACTED = '[redacted]'

/** Header names whose values must never leave the process. */
const SENSITIVE_HEADER_RE = /authorization|cookie|signature|secret|token|api[-_]?key|session/i

/** Paths whose segments/query carry auth tokens or user ids. */
const TOKEN_PATHS = [
  '/invite',
  '/auth/confirm',
  '/unsubscribe',
  '/reset-password',
  '/forgot-password',
]

/** Query parameter names that carry credentials anywhere. */
const SENSITIVE_QUERY_RE = /token|code|key|secret|signature|uid|session|password/i

function scrubQueryString(query: string): string {
  const params = query.split('&').map((pair) => {
    const eq = pair.indexOf('=')
    if (eq === -1) return SENSITIVE_QUERY_RE.test(pair) ? `${pair}=${REDACTED}` : pair
    const name = pair.slice(0, eq)
    return SENSITIVE_QUERY_RE.test(name) ? `${name}=${REDACTED}` : pair
  })
  return params.join('&')
}

/**
 * Token paths lose their query AND the identifying segment
 * (`/invite/<code>` → `/invite/*`); everywhere else keeps the path and
 * redacts credential-ish query values only.
 */
export function scrubUrl(raw: string): string {
  if (!raw) return raw
  const qIndex = raw.indexOf('?')
  const withoutQuery = qIndex === -1 ? raw : raw.slice(0, qIndex)
  const query = qIndex === -1 ? '' : raw.slice(qIndex + 1)

  // Split origin (absolute URL) from path so prefixes match either form.
  const originMatch = withoutQuery.match(/^(https?:\/\/[^/]+)(\/.*)?$/)
  const path = originMatch ? (originMatch[2] ?? '/') : withoutQuery

  const isTokenPath = TOKEN_PATHS.some((p) => path === p || path.startsWith(`${p}/`))
  if (isTokenPath) {
    const kept = path.startsWith('/invite/*') || path.startsWith('/invite/')
      ? '/invite/*'
      : path
    return query ? `${kept}?${REDACTED}` : kept
  }
  if (!query) return withoutQuery
  return `${withoutQuery}?${scrubQueryString(query)}`
}

/** Redact values of sensitive headers; keep the rest for debugging. */
export function scrubHeaders(
  headers: Record<string, unknown> | undefined
): Record<string, unknown> | undefined {
  if (!headers) return headers
  const out: Record<string, unknown> = {}
  for (const [name, value] of Object.entries(headers)) {
    out[name] = SENSITIVE_HEADER_RE.test(name) ? REDACTED : value
  }
  return out
}

/**
 * Redact every leaf value while keeping keys/shape — field NAMES help
 * debugging, values may be balances, debt names or emails (never attach
 * debt data: plan R-35).
 */
export function redactValues(value: unknown, depth = 0): unknown {
  if (depth > 8) return REDACTED
  if (Array.isArray(value)) return value.map((v) => redactValues(v, depth + 1))
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value)) out[k] = redactValues(v, depth + 1)
    return out
  }
  if (value === null || value === undefined) return value
  return REDACTED
}

type ScrubEventLike = {
  request?: {
    url?: string
    headers?: Record<string, unknown>
    data?: unknown
    cookies?: unknown
    query_string?: unknown
  }
  breadcrumbs?: Array<{ data?: Record<string, unknown> }>
  user?: unknown
  extra?: Record<string, unknown>
}

function scrubBreadcrumbData(data: Record<string, unknown>): void {
  for (const key of ['url', 'to', 'from', 'path'] as const) {
    const value = data[key]
    if (typeof value === 'string') data[key] = scrubUrl(value)
  }
  if (data.headers) data.headers = scrubHeaders(data.headers as Record<string, unknown>)
  for (const key of ['data', 'body', 'requestData'] as const) {
    if (data[key] !== undefined) data[key] = redactValues(data[key])
  }
}

/** beforeSend — strips request/headers/bodies/URLs and any user/extra data. */
export function scrubEvent<E extends ScrubEventLike>(event: E): E {
  if (event.user) event.user = undefined // sendDefaultPii false + defensive
  const req = event.request
  if (req) {
    if (typeof req.url === 'string') req.url = scrubUrl(req.url)
    req.headers = scrubHeaders(req.headers)
    if (req.data !== undefined) req.data = redactValues(req.data)
    if (req.cookies !== undefined) req.cookies = REDACTED
    if (typeof req.query_string === 'string') req.query_string = scrubQueryString(req.query_string)
    else if (req.query_string !== undefined) req.query_string = REDACTED
  }
  for (const breadcrumb of event.breadcrumbs ?? []) {
    if (breadcrumb.data) scrubBreadcrumbData(breadcrumb.data)
  }
  if (event.extra) event.extra = redactValues(event.extra) as Record<string, unknown>
  return event
}

/** beforeBreadcrumb — same rules for a single breadcrumb. */
export function scrubBreadcrumb<B extends { data?: Record<string, unknown> }>(breadcrumb: B): B {
  if (breadcrumb.data) scrubBreadcrumbData(breadcrumb.data)
  return breadcrumb
}