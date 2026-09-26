import "server-only"

import { runAnalysis, type AnalysisRunSummary } from "@/lib/pipeline/analysis-pipeline"
import { createRunLogger } from "@/lib/pipeline/run-logger"
import {
  processScheduledResults,
  type ScheduledProcessingSummary,
} from "@/lib/pipeline/scheduled-processing"
import {
  CRON_ANALYSIS_DEADLINE_MS,
  CRON_MIN_ANALYSIS_BUDGET_MS,
  CRON_SCRAPE_TIME_BUDGET_MS,
} from "@/lib/scraping/limits"
import { writeLog } from "@/lib/supabase/queries/logs"

export type CronPipelineSummary = {
  status: "completed" | "completed_with_errors" | "failed"
  scheduledProcessing: ScheduledProcessingSummary | { error: string }
  analysis: AnalysisRunSummary
  durationMs: number
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function finalStatus(
  processing: CronPipelineSummary["scheduledProcessing"],
  analysis: AnalysisRunSummary,
): CronPipelineSummary["status"] {
  const processingStatus = "error" in processing ? "failed" : processing.status
  if (processingStatus === "failed" && analysis.status === "failed") return "failed"
  if (processingStatus === "completed" && analysis.status === "completed") return "completed"
  return "completed_with_errors"
}

/**
 * Automatic pipeline (AGENTS.md section 18): process completed Oxylabs job results, then
 * analyze pending articles. Analysis always runs, even when processing fails.
 */
export async function runCronPipeline(): Promise<CronPipelineSummary> {
  const log = createRunLogger("cron")
  log.info("pipeline started")

  let scheduledProcessing: CronPipelineSummary["scheduledProcessing"]
  try {
    log.info("step 1: processing scheduled results")
    scheduledProcessing = await processScheduledResults({ timeBudgetMs: CRON_SCRAPE_TIME_BUDGET_MS })
  } catch (error) {
    scheduledProcessing = { error: errorMessage(error) }
    log.error(`step 1 failed: ${scheduledProcessing.error}; continuing with analysis`)
  }

  const timeBudgetMs = Math.max(CRON_MIN_ANALYSIS_BUDGET_MS, CRON_ANALYSIS_DEADLINE_MS - log.elapsedMs())
  log.info(`step 2: analyzing pending articles (budget ${Math.round(timeBudgetMs / 1000)} s)`)
  const analysis = await runAnalysis({ timeBudgetMs })

  const summary: CronPipelineSummary = {
    status: finalStatus(scheduledProcessing, analysis),
    scheduledProcessing,
    analysis,
    durationMs: log.elapsedMs(),
  }

  const inserted = "error" in scheduledProcessing ? 0 : (scheduledProcessing.scrape?.articlesInserted ?? 0)
  log.info(`pipeline ${summary.status}: ${inserted} inserted, ${analysis.articlesAnalyzed} analyzed`)
  log.printSummary({
    status: summary.status,
    scheduledProcessing: "error" in scheduledProcessing ? scheduledProcessing : scheduledProcessing.status,
    articlesInserted: inserted,
    articlesAnalyzed: analysis.articlesAnalyzed,
    analysisPendingRemaining: analysis.pendingRemaining,
    durationMs: summary.durationMs,
  })

  await writeLog({
    level: summary.status === "completed" ? "info" : summary.status === "failed" ? "error" : "warn",
    scope: "cron",
    message: `Cron pipeline ${summary.status}: ${inserted} inserted, ${analysis.articlesAnalyzed} analyzed`,
    metadata: summary,
  })
  return summary
}
