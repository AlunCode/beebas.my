/**
 * R-26 (AP-20): full account data export (Blueprint §20.12).
 *
 * KEY ALLOW-LIST — the document is built by explicit field picking, so
 * secrets/ID fields can never appear: no stripe_customer_id, no
 * couple_invite_code / invite tokens, no digest_last_sent, no raw row ids
 * (user/debt/payment/milestone), and NEVER the partner's debts — every
 * loader query is scoped to the caller's user_id (plan R-26 tests).
 *
 * `exportVersion` bumps whenever the schema below changes; the schema is
 * documented in docs/account-export.md.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database'

export const EXPORT_VERSION = 1

type UserRow = Database['public']['Tables']['users']['Row']
type DebtRow = Database['public']['Tables']['debts']['Row']
type PaymentRow = Database['public']['Tables']['payments']['Row']
type MilestoneRow = Database['public']['Tables']['milestones']['Row']

export type AccountExport = {
  exportVersion: number
  exportedAt: string
  profile: {
    email: string
    createdAt: string
    subscriptionStatus: string
  }
  couple: {
    linked: boolean
    partnerEmail: string | null
  }
  preferences: {
    digestOptedOut: boolean
  }
  debts: Array<{
    name: string
    balance: number
    originalBalance: number | null
    interestRate: number
    minimumPayment: number
    debtType: string
    customCategory: string | null
    archivedAt: string | null
    createdAt: string
    updatedAt: string
  }>
  payments: Array<{
    debtName: string | null
    amount: number
    paymentDate: string
    notes: string | null
    createdAt: string
  }>
  milestones: Array<{
    type: string
    achievedAt: string
  }>
}

/** Explicit key allow-list used by the tests (assert allow-, not deny-list). */
export const EXPORT_ALLOWED_KEYS: ReadonlySet<string> = new Set([
  'exportVersion',
  'exportedAt',
  'profile',
  'email',
  'createdAt',
  'subscriptionStatus',
  'couple',
  'linked',
  'partnerEmail',
  'preferences',
  'digestOptedOut',
  'debts',
  'name',
  'balance',
  'originalBalance',
  'interestRate',
  'minimumPayment',
  'debtType',
  'customCategory',
  'archivedAt',
  'updatedAt',
  'payments',
  'debtName',
  'amount',
  'paymentDate',
  'notes',
  'milestones',
  'type',
  'achievedAt',
])

export function buildAccountExport(input: {
  user: Pick<UserRow, 'email' | 'created_at' | 'subscription_status' | 'digest_opted_out'>
  debts: DebtRow[]
  payments: PaymentRow[]
  milestones: MilestoneRow[]
  /** Only the email the couple UI already shows (R-14) — never their data. */
  partnerEmail: string | null
  now?: Date
}): AccountExport {
  const { user, debts, payments, milestones, partnerEmail } = input
  const now = input.now ?? new Date()

  // Payments reference debts by FK; resolve names from the caller's OWN
  // debt list — no extra query and no ids in the output.
  const debtNames = new Map(debts.map((d) => [d.id, d.name]))

  return {
    exportVersion: EXPORT_VERSION,
    exportedAt: now.toISOString(),
    profile: {
      email: user.email,
      createdAt: user.created_at,
      subscriptionStatus: user.subscription_status,
    },
    couple: {
      linked: partnerEmail !== null,
      partnerEmail,
    },
    preferences: {
      digestOptedOut: user.digest_opted_out,
    },
    debts: debts.map((d) => ({
      name: d.name,
      balance: d.balance,
      originalBalance: d.original_balance,
      interestRate: d.interest_rate,
      minimumPayment: d.minimum_payment,
      debtType: d.debt_type,
      customCategory: d.custom_category,
      archivedAt: d.archived_at, // R-28: paid-off history stays in the export
      createdAt: d.created_at,
      updatedAt: d.updated_at,
    })),
    payments: payments.map((p) => ({
      debtName: debtNames.get(p.debt_id) ?? null,
      amount: p.amount,
      paymentDate: p.payment_date,
      notes: p.notes,
      createdAt: p.created_at,
    })),
    milestones: milestones.map((m) => ({
      type: m.type,
      achievedAt: m.achieved_at,
    })),
  }
}

/** Data source contract — the route wires a session-scoped Supabase client. */
export type ExportDataSource = {
  getProfile(): Promise<UserRow | null>
  listDebts(): Promise<DebtRow[]>
  listPayments(): Promise<PaymentRow[]>
  listMilestones(): Promise<MilestoneRow[]>
  getPartnerEmail(): Promise<string | null>
}

/**
 * Session-scoped source: identity comes from the caller's user_id only —
 * no user_id parameter ever reaches the export (plan R-26: partner rows are
 * never fetched, so they can never appear).
 */
export function supabaseExportSource(
  supabase: SupabaseClient<Database>,
  userId: string
): ExportDataSource {
  return {
    async getProfile() {
      const { data } = await supabase
        .from('users')
        .select('email, created_at, subscription_status, digest_opted_out')
        .eq('id', userId)
        .maybeSingle()
      return (data as UserRow | null) ?? null
    },
    async listDebts() {
      const { data } = await supabase
        .from('debts')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: true })
      return (data as DebtRow[] | null) ?? []
    },
    async listPayments() {
      const { data } = await supabase
        .from('payments')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: true })
      return (data as PaymentRow[] | null) ?? []
    },
    async listMilestones() {
      const { data } = await supabase
        .from('milestones')
        .select('*')
        .eq('user_id', userId)
        .order('achieved_at', { ascending: true })
      return (data as MilestoneRow[] | null) ?? []
    },
    async getPartnerEmail() {
      const { data } = await supabase.rpc('get_partner_profile')
      return data?.[0]?.email ?? null
    },
  }
}

/** Load + build the export; null when the profile row is missing. */
export async function loadAccountExport(
  source: ExportDataSource,
  now?: Date
): Promise<AccountExport | null> {
  const user = await source.getProfile()
  if (!user) return null

  const [debts, payments, milestones, partnerEmail] = await Promise.all([
    source.listDebts(),
    source.listPayments(),
    source.listMilestones(),
    source.getPartnerEmail(),
  ])

  return buildAccountExport({ user, debts, payments, milestones, partnerEmail, now })
}