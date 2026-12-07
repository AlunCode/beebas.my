#!/usr/bin/env node
/**
 * R-32 (AP-23): advisory claim guard — fails when banned, unverified
 * marketing phrases from docs/research/banned-claims.txt appear anywhere
 * in app/ (Blueprint §15.3). Wired as `npm run check:claims` and a
 * NON-BLOCKING CI step (plan R-32: "script in CI, advisory").
 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const listPath = join(root, 'docs', 'research', 'banned-claims.txt')
const appDir = join(root, 'app')

const phrases = readFileSync(listPath, 'utf8')
  .split(/\r?\n/)
  .map((line) => line.trim())
  .filter((line) => line.length > 0 && !line.startsWith('#'))

function* walk(dir) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) yield* walk(full)
    else if (/\.(ts|tsx)$/.test(entry)) yield full
  }
}

const hits = []
for (const file of walk(appDir)) {
  const text = readFileSync(file, 'utf8').toLowerCase()
  for (const phrase of phrases) {
    if (text.includes(phrase.toLowerCase())) {
      hits.push(`${file.slice(root.length + 1)} → "${phrase}"`)
    }
  }
}

if (hits.length > 0) {
  console.error('Unverified marketing claim(s) found (docs/research/banned-claims.txt):')
  for (const hit of hits) console.error(`  ${hit}`)
  process.exit(1)
}
console.log(`Banned-claims check passed (${phrases.length} phrase(s) against app/).`)