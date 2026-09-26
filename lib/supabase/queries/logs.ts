import "server-only"

import { SupabaseQueryError } from "@/lib/supabase/errors"
import { createServiceRoleClient } from "@/lib/supabase/server"
import type { LogInsert, LogRow } from "@/lib/supabase/types"

const DEFAULT_LOG_LIMIT = 100

/** Writes one log row. Never throws: logging must not break a pipeline run. */
export async function writeLog(entry: LogInsert): Promise<void> {
  try {
    const { error } = await createServiceRoleClient().from("logs").insert(entry)
    if (error) console.error(`[logs] Failed to write log: ${error.message}`)
  } catch (error) {
    console.error("[logs] Failed to write log:", error instanceof Error ? error.message : error)
  }
}

/** Most recent logs, newest first. */
export async function getRecentLogs(limit: number = DEFAULT_LOG_LIMIT): Promise<LogRow[]> {
  const { data, error } = await createServiceRoleClient()
    .from("logs")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit)

  if (error) throw new SupabaseQueryError("getRecentLogs", error)
  return data
}
