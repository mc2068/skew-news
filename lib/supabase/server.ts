import "server-only"

import { createClient, type SupabaseClient } from "@supabase/supabase-js"

import { getSupabaseServerEnv } from "@/lib/supabase/env"
import type { Database } from "@/lib/supabase/types"

type ServiceRoleClient = SupabaseClient<Database>

let client: ServiceRoleClient | null = null

/** Service-role client for server-side reads and writes. Bypasses RLS: never expose to the browser. */
export function createServiceRoleClient(): ServiceRoleClient {
  if (client) return client

  const { url, serviceRoleKey } = getSupabaseServerEnv()
  client = createClient<Database>(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
  return client
}
