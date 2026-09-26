import "server-only"

import { SupabaseQueryError } from "@/lib/supabase/errors"
import { createServiceRoleClient } from "@/lib/supabase/server"
import type { SourceRow } from "@/lib/supabase/types"

/** All active sources, by name. Scraping and scheduling use only these. */
export async function getActiveSources(): Promise<SourceRow[]> {
  const { data, error } = await createServiceRoleClient()
    .from("sources")
    .select("*")
    .eq("is_active", true)
    .order("name")

  if (error) throw new SupabaseQueryError("getActiveSources", error)
  return data
}

/** Active sources matching the given names (AGENTS.md section 8). */
export async function getActiveSourcesByNames(names: string[]): Promise<SourceRow[]> {
  if (names.length === 0) return []

  const { data, error } = await createServiceRoleClient()
    .from("sources")
    .select("*")
    .eq("is_active", true)
    .in("name", names)
    .order("name")

  if (error) throw new SupabaseQueryError("getActiveSourcesByNames", error)
  return data
}
