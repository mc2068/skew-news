import { requireAdminSecret } from "@/lib/api/admin-auth"
import { syncSchedules } from "@/lib/pipeline/schedule-sync"
import { getSchedulesWithSources } from "@/lib/supabase/queries/schedules"

export const maxDuration = 120

/** Stored Oxylabs schedule rows with their source (AGENTS.md section 18). */
export async function GET(request: Request) {
  const denied = requireAdminSecret(request)
  if (denied) return denied

  try {
    const rows = await getSchedulesWithSources()
    const schedules = rows.map((row) => ({
      source: row.source?.name ?? null,
      listingUrl: row.source?.listing_url ?? null,
      oxylabsScheduleId: row.oxylabs_schedule_id,
      cronExpression: row.cron_expression,
      isActive: row.is_active,
      nextRunAt: row.next_run_at,
      updatedAt: row.updated_at,
    }))
    return Response.json({ schedules })
  } catch (error) {
    console.error("[scheduler] list schedules failed:", error instanceof Error ? error.message : error)
    return Response.json({ error: "Failed to load schedules" }, { status: 500 })
  }
}

/** Sync: one hourly Oxylabs schedule per active source, orphans deactivated (AGENTS.md section 18). */
export async function POST(request: Request) {
  const denied = requireAdminSecret(request)
  if (denied) return denied

  try {
    const summary = await syncSchedules()
    return Response.json(summary, { status: summary.status === "failed" ? 500 : 200 })
  } catch (error) {
    console.error("[scheduler] sync failed:", error instanceof Error ? error.message : error)
    return Response.json({ error: "Schedule sync failed" }, { status: 500 })
  }
}
