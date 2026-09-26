import "server-only"

import { analyzeArticle, toAnalysisInsert, type AnalysisStopReason } from "@/lib/ai/analyze-article"
import { embedArticle, type EmbedArticleResult } from "@/lib/ai/embed-article"
import { errorMessage } from "@/lib/ai/errors"
import { getAnalysisModel, getEmbeddingModel } from "@/lib/ai/gemini"
import {
  ANALYSIS_MODEL_ID,
  ANALYSIS_TIME_BUDGET_MS,
  EMBEDDING_MODEL_ID,
  MIN_ANALYSIS_TEXT_CHARS,
  getAnalysisBatchSize,
  getAnalysisRequestsPerMinute,
  getEmbeddingRequestsPerMinute,
} from "@/lib/ai/limits"
import { createRateLimiter, type RateLimiter } from "@/lib/ai/rate-limiter"
import { createRunLogger, tally, type RunLogger } from "@/lib/pipeline/run-logger"
import { insertArticleAnalysis, updateAnalysisEmbedding } from "@/lib/supabase/queries/analyses"
import {
  getExistingArticleIds,
  getPendingAnalysisArticles,
  markArticleAnalyzed,
} from "@/lib/supabase/queries/articles"
import { writeLog } from "@/lib/supabase/queries/logs"
import type { PendingAnalysisArticleRow } from "@/lib/supabase/types"

export type AnalysisRunInput = {
  /** Analyze at most this many articles in this run. */
  limit?: number
  /** Analyze only these articles, if they are still pending. */
  articleIds?: string[]
  /** No new batch starts after this much of the run (default ANALYSIS_TIME_BUDGET_MS). */
  timeBudgetMs?: number
}

type AnalysisMode = "all_pending" | "limit" | "article_ids"

type BatchResult = { batch: number; analyzed: number; backfilled: number; skipped: number; failed: number }

export type AnalysisRunSummary = {
  status: "completed" | "completed_with_errors" | "failed"
  mode: AnalysisMode
  model: string
  embeddingModel: string
  batchSize: number
  batches: BatchResult[]
  articlesConsidered: number
  articlesAnalyzed: number
  /** Articles that already had an analysis and only needed an embedding (AGENTS.md section 20). */
  articlesBackfilled: number
  articlesSkipped: number
  articlesFailed: number
  skipReasons: Record<string, number>
  failureReasons: Record<string, number>
  pendingRemaining: boolean
  /** Why the run stopped before the pending queue was empty. */
  stoppedReason?: AnalysisStopReason
  durationMs: number
  /** Set when the run itself failed before or between batches. */
  error?: string
}

type ArticleOutcome =
  | { kind: "analyzed" }
  | { kind: "backfilled" }
  | { kind: "skipped"; reason: string }
  | { kind: "failed"; reason: string }

/** Where the next batch of pending articles comes from. */
type BatchSource = {
  next: (size: number) => Promise<PendingAnalysisArticleRow[]>
  hasMore: () => Promise<boolean>
}

type RunState = {
  summary: AnalysisRunSummary
  attemptedIds: Set<string>
  log: RunLogger
  limiter: RateLimiter
  embeddingLimiter: RateLimiter
  requestsPerMinute: number
  embeddingRequestsPerMinute: number
  timeBudgetMs: number
  /** Set on the first Gemini 429 (analysis or embedding); no further model calls are made in this run. */
  quotaExceeded: boolean
}

const TITLE_LOG_CHARS = 70

function shortTitle(title: string): string {
  return title.length > TITLE_LOG_CHARS ? `${title.slice(0, TITLE_LOG_CHARS - 1)}…` : title
}

/** Whether the run must stop calling the model, and why. */
function stopReason(state: RunState): AnalysisStopReason | null {
  if (state.quotaExceeded) return "quota_exceeded"
  if (state.log.elapsedMs() >= state.timeBudgetMs) return "time_budget"
  return null
}

function markQuotaExceeded(state: RunState, model: string, requestsPerMinute: number): void {
  if (state.quotaExceeded) return
  state.quotaExceeded = true
  state.log.warn(
    `Gemini quota exceeded for ${model} (${requestsPerMinute} requests/min limit); stopping run, pending articles stay queued`,
  )
}

function resolveMode(input: AnalysisRunInput): AnalysisMode {
  if (input.articleIds) return "article_ids"
  if (input.limit !== undefined) return "limit"
  return "all_pending"
}

/** All-pending source: the RPC's LEFT JOIN check, minus articles already attempted in this run. */
function pendingQueueSource(attemptedIds: Set<string>): BatchSource {
  const fetchUnattempted = async (size: number) => {
    const rows = await getPendingAnalysisArticles(size + attemptedIds.size)
    return rows.filter((article) => !attemptedIds.has(article.id)).slice(0, size)
  }
  return {
    next: fetchUnattempted,
    hasMore: async () => (await fetchUnattempted(1)).length > 0,
  }
}

/** Selected-IDs source: loaded once; complete and unknown IDs are counted as skipped up front. */
async function selectedIdsSource(articleIds: string[], state: RunState): Promise<BatchSource> {
  const requested = [...new Set(articleIds)]
  const [pending, existingIds] = await Promise.all([
    getPendingAnalysisArticles(requested.length, requested),
    getExistingArticleIds(requested),
  ])
  const pendingIds = new Set(pending.map((article) => article.id))
  const skipCounts = {
    already_analyzed: requested.filter((id) => existingIds.has(id) && !pendingIds.has(id)).length,
    not_found: requested.filter((id) => !existingIds.has(id)).length,
  }

  for (const [reason, count] of Object.entries(skipCounts)) {
    if (count === 0) continue
    tally(state.summary.skipReasons, reason, count)
    state.summary.articlesSkipped += count
    state.summary.articlesConsidered += count
    state.log.info(`skipped ${count} requested article(s): ${reason}`)
  }

  const queue = [...pending]
  return {
    next: async (size) => queue.splice(0, size),
    hasMore: async () => queue.length > 0,
  }
}

/** A model call that was never made; the article stays pending for the next run. */
function stoppedOutcome(reason: AnalysisStopReason): ArticleOutcome {
  return reason === "quota_exceeded"
    ? { kind: "failed", reason: "quota_exceeded" }
    : { kind: "skipped", reason: "time_budget" }
}

async function embed(article: PendingAnalysisArticleRow, state: RunState): Promise<EmbedArticleResult> {
  const result = await embedArticle(
    { title: article.title, rawText: article.raw_text },
    { limiter: state.embeddingLimiter, stopReason: () => stopReason(state) },
  )
  if (result.status === "failed" && result.reason === "quota_exceeded") {
    markQuotaExceeded(state, EMBEDDING_MODEL_ID, state.embeddingRequestsPerMinute)
  }
  return result
}

/** Outcome for an embedding that was not saved; the article stays pending for backfill. */
function embeddingNotSavedOutcome(
  result: Exclude<EmbedArticleResult, { status: "ok" }>,
  title: string,
  state: RunState,
  context: string,
): ArticleOutcome {
  if (result.status === "stopped") {
    state.log.warn(`"${title}": embedding not attempted (${result.reason}); ${context}`)
    return stoppedOutcome(result.reason)
  }
  state.log.error(`"${title}": embedding_${result.reason} (${result.message}); ${context}`)
  return { kind: "failed", reason: `embedding_${result.reason}` }
}

/** No analysis row yet: analyze, embed, save both, then stamp analyzed_at (AGENTS.md sections 19-20). */
async function analyzeAndEmbed(article: PendingAnalysisArticleRow, state: RunState): Promise<ArticleOutcome> {
  const { log } = state
  const title = shortTitle(article.title)

  if (article.raw_text.trim().length < MIN_ANALYSIS_TEXT_CHARS) {
    log.warn(`skipped "${title}": insufficient_text`)
    return { kind: "skipped", reason: "insufficient_text" }
  }

  const result = await analyzeArticle(
    { title: article.title, rawText: article.raw_text },
    { limiter: state.limiter, stopReason: () => stopReason(state) },
  )
  if (result.status === "stopped") return stoppedOutcome(result.reason)
  if (result.status === "failed") {
    if (result.reason === "quota_exceeded") markQuotaExceeded(state, ANALYSIS_MODEL_ID, state.requestsPerMinute)
    log.error(`"${title}": ${result.reason} (${result.message})`)
    return { kind: "failed", reason: result.reason }
  }

  // A failed embedding does not discard the valid analysis: it is saved without an embedding and
  // analyzed_at stays unset, so the next run backfills only the embedding.
  const embedded = await embed(article, state)
  const embedding = embedded.status === "ok" ? embedded.embedding : null

  try {
    const saved = await insertArticleAnalysis(toAnalysisInsert(article.id, result.output, embedding))
    if (saved.status === "duplicate") {
      log.warn(`skipped "${title}": duplicate (already saved by another run)`)
      return { kind: "skipped", reason: "duplicate" }
    }
    if (embedded.status !== "ok") {
      return embeddingNotSavedOutcome(embedded, title, state, "analysis saved, embedding pending")
    }
    await markArticleAnalyzed(article.id)
  } catch (error) {
    log.error(`"${title}": save_failed (${errorMessage(error)})`)
    return { kind: "failed", reason: "save_failed" }
  }

  const { output } = result
  log.info(
    `✓ "${title}": ${output.sentimentLabel}, ${output.politicalFramingLabel} ` +
      `(L${output.leftPercentage}/C${output.centerPercentage}/R${output.rightPercentage}), ` +
      `confidence ${output.confidence.toFixed(2)}, embedded`,
  )
  return { kind: "analyzed" }
}

/** Analysis row exists without an embedding: embed only, never re-analyze (AGENTS.md section 20). */
async function backfillEmbedding(article: PendingAnalysisArticleRow, state: RunState): Promise<ArticleOutcome> {
  const title = shortTitle(article.title)
  const embedded = await embed(article, state)
  if (embedded.status !== "ok") return embeddingNotSavedOutcome(embedded, title, state, "embedding pending")

  try {
    await updateAnalysisEmbedding(article.id, embedded.embedding)
    // Keep an existing analyzed_at; stamp it only when it was never set.
    if (!article.analyzed_at) await markArticleAnalyzed(article.id, { onlyIfUnset: true })
  } catch (error) {
    state.log.error(`"${title}": save_failed (${errorMessage(error)})`)
    return { kind: "failed", reason: "save_failed" }
  }

  state.log.info(`✓ "${title}": embedding backfilled`)
  return { kind: "backfilled" }
}

function processArticle(article: PendingAnalysisArticleRow, state: RunState): Promise<ArticleOutcome> {
  return article.needs_analysis ? analyzeAndEmbed(article, state) : backfillEmbedding(article, state)
}

function recordOutcome(state: RunState, batch: BatchResult, outcome: ArticleOutcome): void {
  const { summary } = state
  summary.articlesConsidered++
  if (outcome.kind === "analyzed") {
    batch.analyzed++
    summary.articlesAnalyzed++
  } else if (outcome.kind === "backfilled") {
    batch.backfilled++
    summary.articlesBackfilled++
  } else if (outcome.kind === "skipped") {
    batch.skipped++
    summary.articlesSkipped++
    tally(summary.skipReasons, outcome.reason)
  } else {
    batch.failed++
    summary.articlesFailed++
    tally(summary.failureReasons, outcome.reason)
  }
}

async function runBatch(articles: PendingAnalysisArticleRow[], state: RunState): Promise<void> {
  const batch: BatchResult = {
    batch: state.summary.batches.length + 1,
    analyzed: 0,
    backfilled: 0,
    skipped: 0,
    failed: 0,
  }
  state.log.info(`batch ${batch.batch}: ${articles.length} article(s)`)

  for (const article of articles) state.attemptedIds.add(article.id)
  const outcomes = await Promise.all(articles.map((article) => processArticle(article, state)))
  for (const outcome of outcomes) recordOutcome(state, batch, outcome)

  state.summary.batches.push(batch)
  state.log.info(
    `batch ${batch.batch} done: analyzed ${batch.analyzed}, backfilled ${batch.backfilled}, ` +
      `skipped ${batch.skipped}, failed ${batch.failed}`,
  )
}

/** Runs batches until the source is empty, the limit is reached, or the time budget is spent. */
async function runBatches(source: BatchSource, limit: number | undefined, state: RunState): Promise<void> {
  const { summary, log } = state
  const batchSize = summary.batchSize

  while (true) {
    const remaining = limit === undefined ? batchSize : limit - state.attemptedIds.size
    if (remaining <= 0) break

    const stop = stopReason(state)
    if (stop) {
      summary.stoppedReason = stop
      if (stop === "time_budget") log.warn("time budget reached; run again to continue")
      break
    }

    const articles = await source.next(Math.min(batchSize, remaining))
    if (articles.length === 0) break

    await runBatch(articles, state)
  }

  // Articles stopped mid-batch were attempted but are still pending in the database.
  if (!summary.stoppedReason && state.quotaExceeded) summary.stoppedReason = "quota_exceeded"
  if (!summary.stoppedReason && summary.skipReasons.time_budget) summary.stoppedReason = "time_budget"
  summary.pendingRemaining = summary.stoppedReason !== undefined || (await source.hasMore())
}

function finalStatus(summary: AnalysisRunSummary): AnalysisRunSummary["status"] {
  if (summary.error) return "failed"
  if (summary.articlesFailed === 0) return "completed"
  return summary.articlesAnalyzed + summary.articlesBackfilled === 0 ? "failed" : "completed_with_errors"
}

async function recordRun(summary: AnalysisRunSummary): Promise<void> {
  const level = summary.status === "completed" ? "info" : summary.status === "failed" ? "error" : "warn"
  await writeLog({
    level,
    scope: "analyze",
    message:
      `Analysis ${summary.status}: ${summary.articlesAnalyzed} analyzed, ` +
      `${summary.articlesBackfilled} backfilled, ${summary.articlesFailed} failed`,
    metadata: summary,
  })
}

/**
 * AI analysis run (AGENTS.md sections 19-20): analyzes and embeds articles with no
 * article_analyses row, and backfills embeddings for analyses without one, in batches.
 * Reusable by POST /api/analyze and the cron pipeline.
 */
export async function runAnalysis(input: AnalysisRunInput = {}): Promise<AnalysisRunSummary> {
  const log = createRunLogger("analyze")
  const mode = resolveMode(input)
  const requestsPerMinute = getAnalysisRequestsPerMinute()
  const embeddingRequestsPerMinute = getEmbeddingRequestsPerMinute()
  const state: RunState = {
    log,
    attemptedIds: new Set(),
    limiter: createRateLimiter(requestsPerMinute),
    embeddingLimiter: createRateLimiter(embeddingRequestsPerMinute),
    requestsPerMinute,
    embeddingRequestsPerMinute,
    timeBudgetMs: input.timeBudgetMs ?? ANALYSIS_TIME_BUDGET_MS,
    quotaExceeded: false,
    summary: {
      status: "completed",
      mode,
      model: ANALYSIS_MODEL_ID,
      embeddingModel: EMBEDDING_MODEL_ID,
      batchSize: getAnalysisBatchSize(),
      batches: [],
      articlesConsidered: 0,
      articlesAnalyzed: 0,
      articlesBackfilled: 0,
      articlesSkipped: 0,
      articlesFailed: 0,
      skipReasons: {},
      failureReasons: {},
      pendingRemaining: false,
      durationMs: 0,
    },
  }

  log.info(`analysis started (mode ${mode}, model ${ANALYSIS_MODEL_ID}, batch size ${state.summary.batchSize})`)
  log.info(`pacing Gemini calls at ${requestsPerMinute} requests/min`)
  log.info(`pacing embeddings (${EMBEDDING_MODEL_ID}) at ${embeddingRequestsPerMinute} requests/min`)

  try {
    // Fail fast on a missing API key instead of failing every article.
    getAnalysisModel()
    getEmbeddingModel()
    const source =
      mode === "article_ids"
        ? await selectedIdsSource(input.articleIds ?? [], state)
        : pendingQueueSource(state.attemptedIds)
    await runBatches(source, input.limit, state)
  } catch (error) {
    state.summary.error = errorMessage(error)
    log.error(`analysis failed: ${state.summary.error}`)
  }

  const summary = state.summary
  summary.status = finalStatus(summary)
  summary.durationMs = log.elapsedMs()

  log.info(`analysis ${summary.status}`)
  log.printSummary(summary)
  await recordRun(summary)
  return summary
}
