#!/usr/bin/env node
/**
 * R-07 guard: fail if subscription_status is written outside the allow-list.
 *
 * Run: node scripts/check-entitlement-writes.mjs
 * Exit 0 = clean; exit 1 = forbidden write found.
 *
 * Allow-list (plan R-07): the webhook (R-06 single writer) and SQL migrations
 * (applied only via approved flow). Everything else must not assign
 * subscription_status via .update( / .upsert(.
 */

import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

const ROOT = process.cwd()

const ALLOW = new Set([
  'app/api/stripe/webhook/route.ts', // R-06 single trusted writer
  'app/api/stripe/webhook/route.tsx',
  'lib/billing/process-event.ts', // R-11 extracted webhook handler (same writer)
])

const SKIP_DIRS = new Set(['node_modules', '.next', '.git', 'coverage', '.turbo'])
const CODE_EXT = /\.(ts|tsx|mjs|js)$/

/** Matches .update({...subscription_status...}) / .upsert({...subscription_status...}) */
const WRITE_RE = /\.(update|upsert)\s*\(\s*\{[^}]*subscription_status/s

function walk(dir, out = []) {
  let entries
  try {
    entries = readdirSync(dir)
  } catch {
    return out
  }
  for (const name of entries) {
    if (SKIP_DIRS.has(name)) continue
    const full = join(dir, name)
    let st
    try {
      st = statSync(full)
    } catch {
      continue
    }
    if (st.isDirectory()) walk(full, out)
    else if (CODE_EXT.test(name)) out.push(full)
  }
  return out
}

const roots = ['app', 'lib'].map((d) => join(ROOT, d)).filter((p) => {
  try {
    return statSync(p).isDirectory()
  } catch {
    return false
  }
})

const violations = []
for (const root of roots) {
  for (const file of walk(root)) {
    const rel = relative(ROOT, file).split(sep).join('/')
    if (ALLOW.has(rel)) continue
    const text = readFileSync(file, 'utf8')
    if (WRITE_RE.test(text)) {
      // Find the line number for the report
      const lines = text.split('\n')
      let lineNo = 0
      for (let i = 0; i < lines.length; i++) {
        if (/\.(update|upsert)\s*\(\s*\{/.test(lines[i])) {
          // check this and next few lines for subscription_status in the object
          const chunk = lines.slice(i, i + 8).join('\n')
          if (chunk.includes('subscription_status')) {
            lineNo = i + 1
            break
          }
        }
      }
      violations.push(`${rel}${lineNo ? `:${lineNo}` : ''}`)
    }
  }
}

if (violations.length > 0) {
  console.error('✖ subscription_status written outside allow-list:')
  for (const v of violations) console.error(`   ${v}`)
  console.error('\nAllow-list: ' + [...ALLOW].join(', '))
  console.error('See BEEBAS_REMEDIATION_PLAN_V1.md R-07 / R-06 (webhook is the single writer).')
  process.exit(1)
}

console.log('✓ no subscription_status writes outside the allow-list')
