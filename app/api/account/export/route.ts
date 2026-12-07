import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { rateLimit } from '@/lib/security/rate-limit'
import { supabaseExportSource, loadAccountExport } from '@/lib/export/account-export'

/**
 * R-26 (AP-20): authenticated JSON export of the caller's OWN data
 * (Blueprint §20.12). Not Pro-gated; rate-limited by R-17 (3 / day).
 * No export contents are logged (plan R-26).
 */
export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })

  // R-17 (AP-13): export, user key, 3 / day, fail-closed.
  const rl = await rateLimit('export', [user.id])
  if (!rl.ok) {
    return NextResponse.json(
      { error: 'Daily export limit reached. Please try again tomorrow.' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfter) } }
    )
  }

  // Session identity only — every query is scoped to the caller (AP-20).
  const doc = await loadAccountExport(supabaseExportSource(supabase, user.id))
  if (!doc) return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })

  const ymd = new Date().toISOString().slice(0, 10).replace(/-/g, '')
  return new NextResponse(JSON.stringify(doc, null, 2), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Content-Disposition': `attachment; filename="beebas-export-${ymd}.json"`,
    },
  })
}