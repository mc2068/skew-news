import "server-only"

import { resolveSources } from "@/lib/pipeline/manual-scrape"
import { createRunLogger, type RunLogger } from "@/lib/pipeline/run-logger"
import { runScrapePipeline, type ScrapeRunSummary } from "@/lib/pipeline/scrape-pipeline"
import { DEFAULT_PER_SOURCE_LIMIT, SCHEDULED_JOB_MAX_AGE_HOURS } from "@/lib/scraping/limits"
import { fetchJobHtml, getScheduleRuns, type ScheduledJob } from "@/lib/scraping/oxylabs-scheduler"
import { writeLog } from "@/lib/supabase/queries/logs"
import {
  getRecordedJobIds,
  getSchedulesWithSources,
  recordScheduleJobs,
  type ScheduleWithSource,
} from "@/lib/supabase/queries/schedules"
import type { SourceRow } from "@/lib/supabase/types"

export type ScheduledProcessingInput = {
  sourceNames?: string[]
  perSourceLimit?: number
  /** Passed to the scrape pipeline: no new source starts after this much of the run. */
  timeBudgetMs?: number
}

export type ScheduledProcessingSummary = {
  status: "completed" | "completed_with_errors" | "failed"
  sourcesSelected: number
  sourcesWithoutSchedule: string[]
  jobsProcessed: number
  jobsSuperseded: number
  jobsFaulted: number
  jobsPending: number
  /** Per-schedule Oxylabs /runs failures; those sources were not processed. */
  scheduleErrors: { source: string; error: string }[]
  /** Scrape-to-insert summary; null when no completed job was waiting. */
  scrape: ScrapeRunSummary | null
  durationMs: number
}

/** The newest unprocessed completed job of one source, plus older ones it replaces. */
type JobPlan = {
  source: SourceRow
  schedule: ScheduleWithSource
  job: ScheduledJob
  superseded: ScheduledJob[]
}

const HOUR_MS = 60 * 60 * 1000

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function isRecent(job: ScheduledJob, now: number): boolean {
  if (!job.createdAt) return true
  return now - new Date(job.createdAt).getTime() <= SCHEDULED_JOB_MAX_AGE_HOURS * HOUR_MS
}

function newestFirst(a: ScheduledJob, b: ScheduledJob): number {
  return (b.createdAt ?? "").localeCompare(a.createdAt ?? "")
}

function jobRow(schedule: ScheduleWithSource, job: ScheduledJob, processedAt: string) {
  return {
    schedule_id: schedule.id,
    oxylabs_run_id: job.runId,
    oxylabs_job_id: job.jobId,
    result_status: job.resultStatus,
    processed_at: processedAt,
  }
}

/**
 * Reads one schedule's runs (never /jobs) and picks the newest unprocessed `done` job.
 * Faulted jobs are recorded right away so they are never retried.
 */
async function planSource(
  source: SourceRow,
  schedule: ScheduleWithSource,
  summary: ScheduledProcessingSummary,
  log: RunLogger,
): Promise<JobPlan | null> {
  const now = Date.now()
  const jobs = (await getScheduleRuns(schedule.oxylabs_schedule_id)).filter((job) => isRecent(job, now))
  const recorded = await getRecordedJobIds(jobs.map((job) => job.jobId))
  const open = jobs.filter((job) => !recorded.has(job.jobId))

  const done = open.filter((job) => job.resultStatus === "done").sort(newestFirst)
  const faulted = open.filter((job) => job.resultStatus === "faulted")
  const pending = open.filter((job) => job.resultStatus === "pending")

  summary.jobsFaulted += faulted.length
  summary.jobsPending += pending.length
  if (faulted.length > 0) {
    const processedAt = new Date().toISOString()
    await recordScheduleJobs(faulted.map((job) => jobRow(schedule, job, processedAt)))
  }

  log.info(
    `${source.name}: ${done.length} done, ${pending.length} pending, ${faulted.length} faulted ` +
      `(unprocessed, last ${SCHEDULED_JOB_MAX_AGE_HOURS}h)`,
  )
  if (done.length === 0) return null

  const [job, ...superseded] = done
  log.info(`${source.name}: processing job ${job.jobId}${superseded.length ? `, superseding ${superseded.length} older` : ""}`)
  return { source, schedule, job, superseded }
}

async function planJobs(
  sources: SourceRow[],
  summary: ScheduledProcessingSummary,
  log: RunLogger,
): Promise<JobPlan[]> {
  const rows = await getSchedulesWithSources()
  // Joined source fields are filtered here in JS, not with .eq on the join (AGENTS.md section 21).
  const scheduleBySource = new Map(rows.filter((row) => row.is_active).map((row) => [row.source_id, row]))
  log.info(`schedules loaded: ${scheduleBySource.size} active`)

  const plans: JobPlan[] = []
  for (const source of sources) {
    const schedule = scheduleBySource.get(source.id)
    if (!schedule) {
      summary.sourcesWithoutSchedule.push(source.name)
      log.warn(`${source.name}: no schedule — run POST /api/oxylabs/schedules`)
      continue
    }
    try {
      const plan = await planSource(source, schedule, summary, log)
      if (plan) plans.push(plan)
    } catch (error) {
      summary.scheduleErrors.push({ source: source.name, error: errorMessage(error) })
      log.error(`${source.name}: could not read schedule runs (${errorMessage(error)})`)
    }
  }
  return plans
}

/** Records the processed job and the jobs it superseded for every source that actually ran. */
async function recordProcessedJobs(
  plans: JobPlan[],
  scrape: ScrapeRunSummary,
  summary: ScheduledProcessingSummary,
): Promise<void> {
  const planByName = new Map(plans.map((plan) => [plan.source.name, plan]))
  const processedAt = new Date().toISOString()
  const rows = []

  for (const result of scrape.sources) {
    const plan = planByName.get(result.name)
    if (!plan || result.skipped) continue
    rows.push(jobRow(plan.schedule, plan.job, processedAt))
    rows.push(...plan.superseded.map((job) => jobRow(plan.schedule, job, processedAt)))
    summary.jobsProcessed += 1
    summary.jobsSuperseded += plan.superseded.length
  }
  await recordScheduleJobs(rows)
}

function finalStatus(summary: ScheduledProcessingSummary): ScheduledProcessingSummary["status"] {
  const scheduleFailures = summary.scheduleErrors.length
  if (!summary.scrape) {
    if (scheduleFailures === 0) return "completed"
    return scheduleFailures === summary.sourcesSelected ? "failed" : "completed_with_errors"
  }
  if (summary.scrape.status === "completed" && scheduleFailures > 0) return "completed_with_errors"
  return summary.scrape.status
}

/**
 * Scheduled result processing (AGENTS.md section 18): completed Oxylabs job HTML is fed into
 * the shared scrape-to-insert pipeline instead of a live homepage fetch.
 */
export async function processScheduledResults(
  input: ScheduledProcessingInput = {},
): Promise<ScheduledProcessingSummary> {
  const log = createRunLogger("scheduler")
  const sources = await resolveSources(input.sourceNames)
  const summary: ScheduledProcessingSummary = {
    status: "completed",
    sourcesSelected: sources.length,
    sourcesWithoutSchedule: [],
    jobsProcessed: 0,
    jobsSuperseded: 0,
    jobsFaulted: 0,
    jobsPending: 0,
    scheduleErrors: [],
    scrape: null,
    durationMs: 0,
  }

  log.info(`scheduled processing started: ${sources.length} source(s)`)
  const plans = await planJobs(sources, summary, log)

  if (plans.length === 0) {
    log.info("no completed unprocessed jobs; nothing to scrape")
  } else {
    const jobBySource = new Map(plans.map((plan) => [plan.source.id, plan.job]))
    summary.scrape = await runScrapePipeline({
      sources: plans.map((plan) => plan.source),
      perSourceLimit: input.perSourceLimit ?? DEFAULT_PER_SOURCE_LIMIT,
      timeBudgetMs: input.timeBudgetMs,
      scope: "scheduler",
      getHomepageHtml: async (source) => {
        const job = jobBySource.get(source.id)
        if (!job) throw new Error(`No scheduled job selected for ${source.name}`)
        return fetchJobHtml(job.jobId)
      },
    })
    await recordProcessedJobs(plans, summary.scrape, summary)
  }

  summary.status = finalStatus(summary)
  summary.durationMs = log.elapsedMs()
  log.info(`scheduled processing ${summary.status}: ${summary.scrape?.articlesInserted ?? 0} article(s) inserted`)
  log.printSummary({ ...summary, scrape: summary.scrape ? "(see scrape summary above)" : null })

  await writeLog({
    level: summary.status === "completed" ? "info" : summary.status === "failed" ? "error" : "warn",
    scope: "scheduler",
    message:
      `Scheduled processing ${summary.status}: ${summary.jobsProcessed} job(s), ` +
      `${summary.scrape?.articlesInserted ?? 0} inserted`,
    metadata: summary,
  })
  return summary
}
