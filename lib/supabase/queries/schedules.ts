import "server-only"

import { SupabaseQueryError } from "@/lib/supabase/errors"
import { createServiceRoleClient } from "@/lib/supabase/server"
import type { Database, OxylabsScheduleRow } from "@/lib/supabase/types"

type ScheduleUpdate = Database["public"]["Tables"]["oxylabs_schedules"]["Update"]
type ScheduleRunInsert = Database["public"]["Tables"]["oxylabs_schedule_runs"]["Insert"]

/** Same chunk size as the URL existence check (AGENTS.md section 9). */
const ID_CHECK_CHUNK_SIZE = 15
export const DEFAULT_SCHEDULE_RUNS_LIMIT = 100

const SCHEDULE_RUNS_SELECT = `
  id, oxylabs_run_id, oxylabs_job_id, result_status, processed_at, created_at,
  schedule:oxylabs_schedules ( oxylabs_schedule_id, source:sources ( name ) )
`

export type ScheduleWithSource = OxylabsScheduleRow & {
  source: { name: string; listing_url: string; is_active: boolean } | null
}

function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = []
  for (let i = 0; i < items.length; i += size) chunks.push(items.slice(i, i + size))
  return chunks
}

/** Every stored schedule with its source. Filter on source fields in JS (AGENTS.md section 21). */
export async function getSchedulesWithSources(): Promise<ScheduleWithSource[]> {
  const { data, error } = await createServiceRoleClient()
    .from("oxylabs_schedules")
    .select("*, source:sources ( name, listing_url, is_active )")
    .order("created_at")

  if (error) throw new SupabaseQueryError("getSchedulesWithSources", error)
  return data
}

export async function insertSchedule(input: {
  sourceId: string
  oxylabsScheduleId: string
  cronExpression: string
  nextRunAt: string | null
}): Promise<void> {
  const { error } = await createServiceRoleClient().from("oxylabs_schedules").insert({
    source_id: input.sourceId,
    oxylabs_schedule_id: input.oxylabsScheduleId,
    cron_expression: input.cronExpression,
    next_run_at: input.nextRunAt,
    is_active: true,
  })
  if (error) throw new SupabaseQueryError("insertSchedule", error)
}

export async function updateSchedule(id: string, patch: ScheduleUpdate): Promise<void> {
  const { error } = await createServiceRoleClient()
    .from("oxylabs_schedules")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", id)
  if (error) throw new SupabaseQueryError("updateSchedule", error)
}

/** Which of the given Oxylabs job IDs are already recorded. Queries in chunks of 15. */
export async function getRecordedJobIds(jobIds: string[]): Promise<Set<string>> {
  const supabase = createServiceRoleClient()
  const recorded = new Set<string>()

  for (const idChunk of chunk([...new Set(jobIds)], ID_CHECK_CHUNK_SIZE)) {
    const { data, error } = await supabase
      .from("oxylabs_schedule_runs")
      .select("oxylabs_job_id")
      .in("oxylabs_job_id", idChunk)
    if (error) throw new SupabaseQueryError("getRecordedJobIds", error)
    for (const row of data) recorded.add(row.oxylabs_job_id)
  }
  return recorded
}

/** Records processed, superseded or faulted jobs. Re-recording a job only refreshes it. */
export async function recordScheduleJobs(rows: ScheduleRunInsert[]): Promise<void> {
  if (rows.length === 0) return
  const { error } = await createServiceRoleClient()
    .from("oxylabs_schedule_runs")
    .upsert(rows, { onConflict: "oxylabs_job_id" })
  if (error) throw new SupabaseQueryError("recordScheduleJobs", error)
}

/** Newest recorded jobs with their source name, for GET /api/oxylabs/runs. */
export async function getRecentScheduleRuns(limit: number = DEFAULT_SCHEDULE_RUNS_LIMIT) {
  const { data, error } = await createServiceRoleClient()
    .from("oxylabs_schedule_runs")
    .select(SCHEDULE_RUNS_SELECT)
    .order("created_at", { ascending: false })
    .limit(limit)

  if (error) throw new SupabaseQueryError("getRecentScheduleRuns", error)
  return data
}
