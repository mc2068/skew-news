import { requireAdminSecret } from "@/lib/api/admin-auth"
import { getRecentScheduleRuns } from "@/lib/supabase/queries/schedules"

/** Recorded Oxylabs scheduled jobs, newest first (AGENTS.md section 18). */
export async function GET(request: Request) {
  const denied = requireAdminSecret(request)
  if (denied) return denied

  try {
    const rows = await getRecentScheduleRuns()
    const runs = rows.map((row) => ({
      source: row.schedule?.source?.name ?? null,
      oxylabsScheduleId: row.schedule?.oxylabs_schedule_id ?? null,
      oxylabsRunId: row.oxylabs_run_id,
      oxylabsJobId: row.oxylabs_job_id,
      resultStatus: row.result_status,
      processedAt: row.processed_at,
      createdAt: row.created_at,
    }))
    return Response.json({ runs })
  } catch (error) {
    console.error("[scheduler] list runs failed:", error instanceof Error ? error.message : error)
    return Response.json({ error: "Failed to load runs" }, { status: 500 })
  }
}
