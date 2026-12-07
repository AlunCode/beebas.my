/**
 * R-26 (AP-20) account export tests — plan R-26 test cases:
 * own rows only, partner excluded (source scoping), unauthenticated 401,
 * allow-list (not deny-list), 4th request → 429, 0-debt valid JSON,
 * large account completes quickly.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database'
import {
  buildAccountExport,
  loadAccountExport,
  supabaseExportSource,
  EXPORT_VERSION,
  EXPORT_ALLOWED_KEYS,
} from '../account-export'
import { createClient } from '@/lib/supabase/server'
import { rateLimit } from '@/lib/security/rate-limit'
import { GET } from '@/app/api/account/export/route'

vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }))
vi.mock('@/lib/security/rate-limit', () => ({ rateLimit: vi.fn() }))

// ── fixtures (Row shapes) ────────────────────────────────────────────────
type BuildInput = Parameters<typeof buildAccountExport>[0]

const profileA: BuildInput['user'] = {
  email: 'a@example.com',
  created_at: '2026-01-05T00:00:00.000Z',
  subscription_status: 'pro',
  digest_opted_out: false,
}

const debtA: BuildInput['debts'][number] = {
  id: 'debt-1',
  user_id: 'user-a',
  name: 'A Credit Card',
  balance: 5000,
  interest_rate: 18,
  minimum_payment: 150,
  debt_type: 'credit_card',
  original_balance: 6000,
  custom_category: null,
  client_id: null,
  archived_at: null,
  created_at: '2026-01-06T00:00:00.000Z',
  updated_at: '2026-01-07T00:00:00.000Z',
}

const paymentA: BuildInput['payments'][number] = {
  id: 'pay-1',
  debt_id: 'debt-1',
  user_id: 'user-a',
  amount: 50,
  payment_date: '2026-01-08',
  notes: null,
  client_id: null,
  created_at: '2026-01-08T00:00:00.000Z',
}

const milestoneA: BuildInput['milestones'][number] = {
  id: 'ms-1',
  user_id: 'user-a',
  type: 'first_debt_paid',
  achieved_at: '2026-01-09T00:00:00.000Z',
  debt_id: null,
  client_id: null,
}

function fullDoc() {
  return buildAccountExport({
    user: profileA,
    debts: [debtA],
    payments: [paymentA],
    milestones: [milestoneA],
    partnerEmail: 'partner@example.com',
    now: new Date('2026-02-01T00:00:00.000Z'),
  })
}

function collectKeys(value: unknown, out = new Set<string>()): Set<string> {
  if (Array.isArray(value)) {
    value.forEach((v) => collectKeys(v, out))
  } else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      out.add(k)
      collectKeys(v, out)
    }
  }
  return out
}

describe('buildAccountExport (plan R-26)', () => {
  it('contains only the caller-supplied rows (user A export)', () => {
    const doc = fullDoc()
    expect(doc.debts.map((d) => d.name)).toEqual(['A Credit Card'])
    expect(doc.payments).toHaveLength(1)
    expect(doc.payments[0].debtName).toBe('A Credit Card') // resolved, no ids
    expect(doc.milestones.map((m) => m.type)).toEqual(['first_debt_paid'])
  })

  it('every key in the document is on the allow-list (no secrets/IDs)', () => {
    const doc = fullDoc()
    for (const key of collectKeys(doc)) {
      expect(EXPORT_ALLOWED_KEYS.has(key), `unexpected key: ${key}`).toBe(true)
    }
    const json = JSON.stringify(doc)
    for (const forbidden of [
      'stripe_customer_id',
      'couple_invite_code',
      'token_hash',
      'user_id',
      'debt_id',
      'digest_last_sent',
    ]) {
      expect(json).not.toContain(forbidden)
    }
  })

  it('exports a valid document for a user with 0 debts', () => {
    const doc = buildAccountExport({
      user: profileA,
      debts: [],
      payments: [],
      milestones: [],
      partnerEmail: null,
    })
    expect(doc.debts).toEqual([])
    expect(doc.couple).toEqual({ linked: false, partnerEmail: null })
    expect(doc.exportVersion).toBe(EXPORT_VERSION)
    expect(() => JSON.parse(JSON.stringify(doc))).not.toThrow()
  })

  it('builds a large export (1,000 debts) well under the timeout', () => {
    const debts = Array.from({ length: 1000 }, (_, i) => ({
      ...debtA,
      id: `d-${i}`,
      name: `Debt ${i}`,
    }))
    const started = Date.now()
    const doc = buildAccountExport({
      user: profileA,
      debts,
      payments: [],
      milestones: [],
      partnerEmail: null,
    })
    expect(doc.debts).toHaveLength(1000)
    expect(Date.now() - started).toBeLessThan(1000)
  })

  it('carries the partner email only (never their rows)', () => {
    const doc = fullDoc()
    expect(doc.couple.linked).toBe(true)
    expect(doc.couple.partnerEmail).toBe('partner@example.com')
  })

  it('includes archived debts (paid-off history) with their marker', () => {
    const archived: BuildInput['debts'][number] = {
      ...debtA,
      id: 'debt-2',
      name: 'Old Paid Loan',
      archived_at: '2026-03-01T00:00:00.000Z',
    }
    const doc = buildAccountExport({
      user: profileA,
      debts: [debtA, archived],
      payments: [],
      milestones: [],
      partnerEmail: null,
    })
    expect(doc.debts.map((d) => d.name)).toEqual(['A Credit Card', 'Old Paid Loan'])
    expect(doc.debts[0].archivedAt).toBeNull()
    expect(doc.debts[1].archivedAt).toBe('2026-03-01T00:00:00.000Z')
    expect(EXPORT_ALLOWED_KEYS.has('archivedAt')).toBe(true)
  })
})

// ── fake Supabase client (records eq() filters per table) ────────────────

type RecordedCall = { table: string; eqs: Array<[string, unknown]> }

/** Minimal thenable query chain — no `any`, no supabase types needed. */
type FakeChain = {
  select: () => FakeChain
  order: () => FakeChain
  eq: (col: string, val: unknown) => FakeChain
  maybeSingle: () => Promise<{ data: unknown; error: null }>
  then: (
    onFulfilled?: ((value: { data: unknown[]; error: null }) => unknown) | null,
    onRejected?: ((reason: unknown) => unknown) | null
  ) => Promise<unknown>
}

function fakeClient(opts: {
  user: { id: string } | null
  profile?: Record<string, unknown> | null
  rows?: Record<string, unknown[]>
  partnerProfile?: Array<{ id: string; email: string }> | null
}) {
  const calls: RecordedCall[] = []
  const client = {
    auth: { getUser: async () => ({ data: { user: opts.user } }) },
    from(table: string) {
      const call: RecordedCall = { table, eqs: [] }
      calls.push(call)
      const rows = opts.rows?.[table] ?? []
      const single = table === 'users' ? (opts.profile ?? null) : null
      const b: FakeChain = {
        select: () => b,
        order: () => b,
        eq: (col, val) => {
          call.eqs.push([col, val])
          return b
        },
        maybeSingle: async () => ({ data: single, error: null }),
        then: (onFulfilled, onRejected) =>
          Promise.resolve({ data: rows, error: null }).then(onFulfilled, onRejected),
      }
      return b
    },
    rpc: async () => ({ data: opts.partnerProfile ?? null, error: null }),
  }
  return { client: client as unknown as SupabaseClient<Database>, calls }
}

describe('supabaseExportSource (plan R-26: own rows only)', () => {
  it('scopes every row query to the caller — partner rows are never fetched', async () => {
    const { client, calls } = fakeClient({
      user: { id: 'user-a' },
      profile: profileA,
      rows: { debts: [debtA], payments: [paymentA], milestones: [milestoneA] },
    })
    const doc = await loadAccountExport(supabaseExportSource(client, 'user-a'))

    expect(doc).not.toBeNull()
    const eqsFor = (table: string) => calls.find((c) => c.table === table)?.eqs ?? []
    expect(eqsFor('users')).toContainEqual(['id', 'user-a'])
    expect(eqsFor('debts')).toContainEqual(['user_id', 'user-a'])
    expect(eqsFor('payments')).toContainEqual(['user_id', 'user-a'])
    expect(eqsFor('milestones')).toContainEqual(['user_id', 'user-a'])
    expect(doc!.debts.map((d) => d.name)).toEqual(['A Credit Card'])
  })
})

// ── route (plan R-26: 401, 429, headers, valid JSON) ─────────────────────

const mockedCreateClient = vi.mocked(createClient)
const mockedRateLimit = vi.mocked(rateLimit)

describe('GET /api/account/export (plan R-26)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('unauthenticated → 401', async () => {
    mockedCreateClient.mockResolvedValue({
      auth: { getUser: async () => ({ data: { user: null } }) },
    } as never)
    const res = await GET()
    expect(res.status).toBe(401)
  })

  it('4th request in a day → 429 with Retry-After', async () => {
    const { client } = fakeClient({ user: { id: 'user-a' }, profile: profileA })
    mockedCreateClient.mockResolvedValue(client as never)
    mockedRateLimit.mockResolvedValue({ ok: false, retryAfter: 3600 })

    const res = await GET()
    expect(res.status).toBe(429)
    expect(res.headers.get('Retry-After')).toBe('3600')
  })

  it('valid export → attachment headers + parseable JSON (0 debts)', async () => {
    const { client } = fakeClient({
      user: { id: 'user-a' },
      profile: profileA,
      rows: { debts: [], payments: [], milestones: [] },
    })
    mockedCreateClient.mockResolvedValue(client as never)
    mockedRateLimit.mockResolvedValue({ ok: true, retryAfter: 0 })

    const res = await GET()
    expect(res.status).toBe(200)
    expect(res.headers.get('Cache-Control')).toBe('no-store')
    expect(res.headers.get('Content-Disposition')).toMatch(
      /^attachment; filename="beebas-export-\d{8}\.json"$/
    )
    const doc = JSON.parse(await res.text())
    expect(doc.exportVersion).toBe(EXPORT_VERSION)
    expect(doc.debts).toEqual([])
  })
})