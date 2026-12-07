#!/usr/bin/env node
/**
 * R-37: bundle secret guard — scans `.next/static` (the assets that ship
 * to browsers) for credentials that must never reach the client:
 *   - SUPABASE_SERVICE_ROLE_KEY name, `sb_secret_` keys, `service_role`
 *   - Stripe secret keys (`sk_live_`, `sk_test_`), webhook secrets
 *     (`whsec_`), Resend keys (`re_` + entropy)
 * Public values (`sb_publishable_`, `NEXT_PUBLIC_*`) are ALLOWED.
 * Runs in CI after `next build` (blocking — plan R-37 "fail CI on match").
 *
 * Self-test: drop a fake `sk_live_…` file into .next/static and re-run.
 */
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs'
import { join, dirname, extname, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const staticDir = join(root, '.next', 'static')

// [label, RegExp] — entropy floors keep innocuous substrings ("store_",
// "re_created") from tripping the short prefixes (plan R-37 lists re_).
const PATTERNS = [
  ['SUPABASE_SERVICE_ROLE_KEY (name in client bundle)', /SUPABASE_SERVICE_ROLE_KEY/],
  ['supabase secret key (sb_secret_)', /sb_secret_[A-Za-z0-9_-]{10,}/],
  ['service_role claim/role', /service_role/],
  ['stripe live secret (sk_live_)', /sk_live_[A-Za-z0-9_-]{10,}/],
  ['stripe test secret (sk_test_)', /sk_test_[A-Za-z0-9_-]{10,}/],
  ['stripe webhook secret (whsec_)', /whsec_[A-Za-z0-9_-]{10,}/],
  ['resend key (re_ + entropy)', /(^|[^A-Za-z0-9])re_[A-Za-z0-9]{12,}/],
]

const SCANNABLE = new Set(['.js', '.mjs', '.css', '.map', '.txt', '.html'])

function* walk(dir) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) yield* walk(full)
    else if (SCANNABLE.has(extname(entry))) yield full
  }
}

if (!existsSync(staticDir)) {
  console.error('✗ .next/static not found — run `npm run build` first.')
  process.exit(1)
}

const hits = []
let scanned = 0
for (const file of walk(staticDir)) {
  scanned++
  const text = readFileSync(file, 'utf8')
  for (const [label, re] of PATTERNS) {
    if (re.test(text)) hits.push(`${relative(root, file)} → ${label}`)
  }
}

if (hits.length > 0) {
  console.error('✗ Secret material found in the client bundle (.next/static):')
  for (const hit of hits) console.error(`  ${hit}`)
  console.error('\nA server-only secret reached the browser bundle. Remove it,')
  console.error('rotate the exposed credential, and re-run `npm run build`.')
  process.exit(1)
}
console.log(`✓ bundle guard passed (${scanned} file(s) in .next/static, ${PATTERNS.length} patterns).`)