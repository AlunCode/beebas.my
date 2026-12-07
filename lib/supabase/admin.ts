import 'server-only' // R-37: client-side imports of this module fail at build

import { createClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database'

// Service-role client for server-to-server operations (cron jobs, webhooks).
// Never expose this client to the browser.
export function createAdminClient() {
  return createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )
}
