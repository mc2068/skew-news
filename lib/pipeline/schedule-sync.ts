import "server-only"

import { getParserStrategy } from "@/lib/parsing/strategies"
import { createRunLogger, type RunLogger } from "@/lib/pipeline/run-logger"
import { OXYLABS_SCHEDULE_CRON, OXYLABS_SCHEDULE_LIFETIME_DAYS } from "@/lib/scraping/limits"
import {
  createSchedule,
  getSchedule,
  listScheduleIds,
  setScheduleActive,
  type OxylabsSchedule,
  type ScheduleItem,
} from "@/lib/scraping/oxylabs-scheduler"
import { writeLog } from "@/lib/supabase/queries/logs"
import {
  getSchedulesWithSources,
  insertSchedule,
  updateSchedule,
  type ScheduleWithSource,
} from "@/lib/supabase/queries/schedules"
import { getActiveSources } from "@/lib/supabase/queries/sources"
import type { SourceRow } from "@/lib/supabase/types"

type SyncAction = "created" | "recreated" | "reactivated" | "unchanged"

export type ScheduleSyncSummary = {
  status: "completed" | "completed_with_errors" | "failed"
  activeSources: number
  created: number
  recreated: number
  reactivated: number
  unchanged: number
  deactivated: number
  orphansDeactivated: number
  errors: { target: string; error: string }[]
  durationMs: number
}

const DAY_MS = 24 * 60 * 60 * 1000

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function scheduleItem(source: SourceRow): ScheduleItem {
  const render = getParserStrategy(source.parser_strategy).renderHomepage
  return { source: "universal", url: source.listing_url, ...(render ? { render: "html" as const } : {}) }
}

/** One hourly homepage-only Oxylabs schedule for a source (AGENTS.md section 18). */
function createSourceSchedule(source: SourceRow): Promise<OxylabsSchedule> {
  return createSchedule({
    cron: OXYLABS_SCHEDULE_CRON,
    items: [scheduleItem(source)],
    endTime: new Date(Date.now() + OXYLABS_SCHEDULE_LIFETIME_DAYS * DAY_MS),
  })
}

function isExpired(schedule: OxylabsSchedule): boolean {
  return schedule.endTime !== null && new Date(schedule.endTime).getTime() <= Date.now()
}

/** Creates, recreates, reactivates or refreshes the schedule of one active source. */
async function syncSource(
  source: SourceRow,
  row: ScheduleWithSource | undefined,
  log: RunLogger,
): Promise<SyncAction> {
  if (!row) {
    const created = await createSourceSchedule(source)
    await insertSchedule({
      sourceId: source.id,
      oxylabsScheduleId: created.scheduleId,
      cronExpression: OXYLABS_SCHEDULE_CRON,
      nextRunAt: created.nextRunAt,
    })
    log.info(`${source.name}: created schedule ${created.scheduleId}`)
    return "created"
  }

  const remote = await getSchedule(row.oxylabs_schedule_id)
  if (!remote || isExpired(remote)) {
    // The old ID leaves the DB here, so the orphan pass below deactivates it on Oxylabs.
    const created = await createSourceSchedule(source)
    await updateSchedule(row.id, {
      oxylabs_schedule_id: created.scheduleId,
      cron_expression: OXYLABS_SCHEDULE_CRON,
      next_run_at: created.nextRunAt,
      is_active: true,
    })
    log.info(`${source.name}: schedule ${row.oxylabs_schedule_id} missing or expired; recreated as ${created.scheduleId}`)
    return "recreated"
  }

  const current = remote
  if (!current.active) await setScheduleActive(current.scheduleId, true)
  await updateSchedule(row.id, { next_run_at: current.nextRunAt, is_active: true })

  if (!current.active || !row.is_active) {
    log.info(`${source.name}: reactivated schedule ${current.scheduleId}`)
    return "reactivated"
  }
  log.info(`${source.name}: schedule ${current.scheduleId} unchanged (next run ${current.nextRunAt ?? "unknown"})`)
  return "unchanged"
}

/** Deactivates schedules whose source is no longer active. */
async function deactivateInactiveSources(
  rows: ScheduleWithSource[],
  activeIds: Set<string>,
  summary: ScheduleSyncSummary,
  log: RunLogger,
): Promise<void> {
  for (const row of rows) {
    if (!row.is_active || activeIds.has(row.source_id)) continue
    const name = row.source?.name ?? row.source_id
    try {
      await setScheduleActive(row.oxylabs_schedule_id, false)
      await updateSchedule(row.id, { is_active: false })
      summary.deactivated += 1
      log.info(`${name}: source inactive; deactivated schedule ${row.oxylabs_schedule_id}`)
    } catch (error) {
      summary.errors.push({ target: name, error: errorMessage(error) })
      log.error(`${name}: deactivation failed (${errorMessage(error)})`)
    }
  }
}

/** Orphan deactivation (AGENTS.md section 18): Oxylabs schedules not stored in the DB. */
async function deactivateOrphans(summary: ScheduleSyncSummary, log: RunLogger): Promise<void> {
  const [remoteIds, rows] = await Promise.all([listScheduleIds(), getSchedulesWithSources()])
  const storedIds = new Set(rows.map((row) => row.oxylabs_schedule_id))
  const orphans = remoteIds.filter((id) => !storedIds.has(id))
  log.info(`Oxylabs schedules: ${remoteIds.length}, stored: ${storedIds.size}, orphans: ${orphans.length}`)

  for (const id of orphans) {
    try {
      await setScheduleActive(id, false)
      summary.orphansDeactivated += 1
      log.info(`deactivated orphan schedule ${id}`)
    } catch (error) {
      summary.errors.push({ target: `orphan ${id}`, error: errorMessage(error) })
      log.error(`orphan ${id}: deactivation failed (${errorMessage(error)})`)
    }
  }
}

function finalStatus(summary: ScheduleSyncSummary): ScheduleSyncSummary["status"] {
  if (summary.errors.length === 0) return "completed"
  const synced = summary.created + summary.recreated + summary.reactivated + summary.unchanged
  return synced === 0 && summary.activeSources > 0 ? "failed" : "completed_with_errors"
}

/**
 * Sync schedules route (AGENTS.md section 18): one hourly Oxylabs schedule per active
 * source homepage, inactive sources deactivated, then orphaned Oxylabs schedules deactivated.
 */
export async function syncSchedules(): Promise<ScheduleSyncSummary> {
  const log = createRunLogger("scheduler")
  const summary: ScheduleSyncSummary = {
    status: "completed",
    activeSources: 0,
    created: 0,
    recreated: 0,
    reactivated: 0,
    unchanged: 0,
    deactivated: 0,
    orphansDeactivated: 0,
    errors: [],
    durationMs: 0,
  }

  log.info("schedule sync started")
  const [sources, rows] = await Promise.all([getActiveSources(), getSchedulesWithSources()])
  summary.activeSources = sources.length
  log.info(`active sources: ${sources.map((source) => source.name).join(", ") || "none"}`)

  const rowBySource = new Map(rows.map((row) => [row.source_id, row]))
  for (const source of sources) {
    try {
      summary[await syncSource(source, rowBySource.get(source.id), log)] += 1
    } catch (error) {
      summary.errors.push({ target: source.name, error: errorMessage(error) })
      log.error(`${source.name}: sync failed (${errorMessage(error)})`)
    }
  }

  await deactivateInactiveSources(rows, new Set(sources.map((source) => source.id)), summary, log)

  try {
    await deactivateOrphans(summary, log)
  } catch (error) {
    summary.errors.push({ target: "orphan check", error: errorMessage(error) })
    log.error(`orphan check failed (${errorMessage(error)})`)
  }

  summary.status = finalStatus(summary)
  summary.durationMs = log.elapsedMs()
  log.info(`schedule sync ${summary.status}`)
  log.printSummary(summary)

  await writeLog({
    level: summary.status === "completed" ? "info" : summary.status === "failed" ? "error" : "warn",
    scope: "scheduler",
    message:
      `Schedule sync ${summary.status}: ${summary.created} created, ${summary.recreated} recreated, ` +
      `${summary.deactivated + summary.orphansDeactivated} deactivated`,
    metadata: summary,
  })
  return summary
}
