import "server-only"

import { parseArticlePage } from "@/lib/parsing/article-page"
import { checkArticleUrl } from "@/lib/parsing/article-url"
import { validateArticle } from "@/lib/parsing/article-validation"
import { extractCandidateLinks } from "@/lib/parsing/homepage-links"
import { getParserStrategy, type ParserStrategy } from "@/lib/parsing/strategies"
import { normalizeUrl } from "@/lib/parsing/url"
import { createRunLogger, tally, type RunLogger } from "@/lib/pipeline/run-logger"
import { DETAIL_ATTEMPTS_MULTIPLIER, DETAIL_CONCURRENCY } from "@/lib/scraping/limits"
import { fetchPageHtml } from "@/lib/scraping/oxylabs-client"
import { getExistingArticleUrls, insertArticle } from "@/lib/supabase/queries/articles"
import type { SourceRow } from "@/lib/supabase/types"

/**
 * Where a source's homepage HTML comes from: a live Oxylabs fetch for manual scraping,
 * or a completed Oxylabs Scheduler job result (AGENTS.md sections 16 and 18).
 */
export type HomepageHtmlProvider = (source: SourceRow, strategy: ParserStrategy) => Promise<string>

export type SourceRunResult = {
  name: string
  inserted: number
  rejected: number
  failed: number
  error?: string
  /** Set when the run's time budget ran out before this source started; it was not fetched. */
  skipped?: "time_budget"
}

export type ScrapeRunSummary = {
  status: "completed" | "completed_with_errors" | "failed"
  perSourceLimit: number
  sourcesChecked: number
  sourcesSkipped: number
  candidatesFound: number
  candidatesRejected: number
  duplicatesSkipped: number
  detailPagesScraped: number
  articlesInserted: number
  articlesRejected: number
  articlesFailed: number
  durationMs: number
  rejectionReasons: Record<string, number>
  sources: SourceRunResult[]
}

type RunCounters = Omit<ScrapeRunSummary, "status" | "perSourceLimit" | "durationMs" | "sources">

type RunContext = {
  counters: RunCounters
  /** Normalized original and canonical URLs seen in this run, for in-run dedupe. */
  seenUrls: Set<string>
  log: RunLogger
  /** No new source or detail wave starts once this much of the run has elapsed. */
  timeBudgetMs: number
}

function budgetSpent(context: RunContext): boolean {
  return context.log.elapsedMs() >= context.timeBudgetMs
}

type DetailOutcome = "inserted" | "duplicate" | "rejected" | "failed"

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/** Homepage links that pass the candidate URL check, new to this run and to Supabase. */
async function selectCandidates(
  html: string,
  source: SourceRow,
  strategy: ParserStrategy,
  context: RunContext,
): Promise<string[]> {
  const { counters, seenUrls, log } = context
  const links = extractCandidateLinks(html, strategy)
  counters.candidatesFound += links.length
  log.info(`  candidate links found: ${links.length}`)

  const accepted: string[] = []
  let rejected = 0
  for (const link of links) {
    const check = checkArticleUrl(link, source.listing_url, strategy)
    if (!check.ok) {
      rejected += 1
      tally(counters.rejectionReasons, `candidate:${check.reason}`)
    } else if (!accepted.includes(check.url)) {
      accepted.push(check.url)
    }
  }
  counters.candidatesRejected += rejected
  log.info(`  candidates rejected before detail scrape: ${rejected}`)

  const existing = await getExistingArticleUrls(accepted)
  const fresh = accepted.filter((url) => !existing.has(url) && !seenUrls.has(url))
  const duplicates = accepted.length - fresh.length
  counters.duplicatesSkipped += duplicates
  log.info(`  duplicates skipped: ${duplicates}`)

  return fresh
}

/** True when a canonical URL different from the original is already stored or seen. */
async function isCanonicalDuplicate(
  canonicalUrl: string | null | undefined,
  originalUrl: string,
  seenUrls: Set<string>,
): Promise<boolean> {
  if (!canonicalUrl || canonicalUrl === originalUrl) return false
  if (seenUrls.has(canonicalUrl)) return true
  return (await getExistingArticleUrls([canonicalUrl])).size > 0
}

/** Scrapes, validates and inserts one article detail page. Never throws. */
async function processDetailPage(
  url: string,
  source: SourceRow,
  strategy: ParserStrategy,
  context: RunContext,
): Promise<DetailOutcome> {
  const { counters, seenUrls, log } = context
  seenUrls.add(url)

  try {
    const page = await fetchPageHtml(url, { render: strategy.renderArticle })
    counters.detailPagesScraped += 1

    const parsed = parseArticlePage(page.html, normalizeUrl(page.finalUrl) ?? url, strategy)
    const validation = validateArticle(parsed, url, source, strategy)
    if (!validation.ok) {
      tally(counters.rejectionReasons, `article:${validation.reason}`)
      log.info(`    rejected (${validation.reason}): ${url}`)
      return "rejected"
    }

    const canonicalUrl = validation.article.canonical_url
    if (await isCanonicalDuplicate(canonicalUrl, url, seenUrls)) return "duplicate"
    if (canonicalUrl) seenUrls.add(canonicalUrl)

    const result = await insertArticle(validation.article)
    if (result.status === "duplicate") return "duplicate"
    log.info(`    inserted: ${validation.article.title}`)
    return "inserted"
  } catch (error) {
    log.warn(`    failed: ${url} (${errorMessage(error)})`)
    return "failed"
  }
}

/** Runs one source through the pipeline. Source-level errors are caught and reported. */
async function processSource(
  source: SourceRow,
  perSourceLimit: number,
  getHomepageHtml: HomepageHtmlProvider,
  context: RunContext,
): Promise<SourceRunResult> {
  const { counters, log } = context
  const strategy = getParserStrategy(source.parser_strategy)
  const result: SourceRunResult = { name: source.name, inserted: 0, rejected: 0, failed: 0 }
  log.info(`▶ ${source.name} (strategy: ${strategy.name})`)

  try {
    const html = await getHomepageHtml(source, strategy)
    log.info(`  homepage fetched (${Math.round(html.length / 1024)} KB)`)

    const candidates = await selectCandidates(html, source, strategy, context)
    const budget = Math.min(candidates.length, perSourceLimit * DETAIL_ATTEMPTS_MULTIPLIER)
    let attempted = 0

    // Waves never exceed the remaining insert quota, so a source cannot overshoot its limit.
    while (result.inserted < perSourceLimit && attempted < budget) {
      if (budgetSpent(context)) {
        log.warn(`  time budget reached; stopping ${source.name} early`)
        break
      }
      const waveSize = Math.min(DETAIL_CONCURRENCY, perSourceLimit - result.inserted, budget - attempted)
      const wave = candidates.slice(attempted, attempted + waveSize)
      attempted += wave.length

      const outcomes = await Promise.all(
        wave.map((url) => processDetailPage(url, source, strategy, context)),
      )
      for (const outcome of outcomes) {
        if (outcome === "inserted") result.inserted += 1
        else if (outcome === "rejected") result.rejected += 1
        else if (outcome === "failed") result.failed += 1
        else counters.duplicatesSkipped += 1
      }
    }

    log.info(`  ${source.name}: inserted ${result.inserted}, rejected ${result.rejected}, failed ${result.failed}`)
  } catch (error) {
    result.error = errorMessage(error)
    log.error(`${source.name} failed: ${result.error}`)
  }

  counters.articlesInserted += result.inserted
  counters.articlesRejected += result.rejected
  counters.articlesFailed += result.failed
  return result
}

function runStatus(results: readonly SourceRunResult[]): ScrapeRunSummary["status"] {
  const ran = results.filter((result) => !result.skipped)
  const errored = ran.filter((result) => result.error).length
  if (results.length === 0) return "failed"
  if (ran.length === 0) return "completed_with_errors"
  if (errored === ran.length) return "failed"
  return errored > 0 ? "completed_with_errors" : "completed"
}

/**
 * The scrape-to-insert pipeline (AGENTS.md section 9). Shared by manual scraping and
 * scheduler processing, which differ only in `getHomepageHtml`. Sources run one at a time;
 * one failing source never stops the others. With `timeBudgetMs`, sources not started
 * in time are returned as skipped without fetching their homepage.
 */
export async function runScrapePipeline(options: {
  sources: readonly SourceRow[]
  perSourceLimit: number
  getHomepageHtml: HomepageHtmlProvider
  scope?: string
  timeBudgetMs?: number
}): Promise<ScrapeRunSummary> {
  const log = createRunLogger(options.scope ?? "scrape")
  const context: RunContext = {
    log,
    seenUrls: new Set(),
    timeBudgetMs: options.timeBudgetMs ?? Number.POSITIVE_INFINITY,
    counters: {
      sourcesChecked: 0,
      sourcesSkipped: 0,
      candidatesFound: 0,
      candidatesRejected: 0,
      duplicatesSkipped: 0,
      detailPagesScraped: 0,
      articlesInserted: 0,
      articlesRejected: 0,
      articlesFailed: 0,
      rejectionReasons: {},
    },
  }

  log.info(`scrape started: ${options.sources.length} source(s), up to ${options.perSourceLimit} per source`)
  log.info(`selected sources: ${options.sources.map((source) => source.name).join(", ")}`)

  const results: SourceRunResult[] = []
  for (const source of options.sources) {
    if (budgetSpent(context)) {
      context.counters.sourcesSkipped += 1
      log.warn(`time budget reached; skipping ${source.name}`)
      results.push({ name: source.name, inserted: 0, rejected: 0, failed: 0, skipped: "time_budget" })
      continue
    }
    context.counters.sourcesChecked += 1
    results.push(await processSource(source, options.perSourceLimit, options.getHomepageHtml, context))
  }

  const summary: ScrapeRunSummary = {
    status: runStatus(results),
    perSourceLimit: options.perSourceLimit,
    ...context.counters,
    durationMs: log.elapsedMs(),
    sources: results,
  }

  if (summary.status === "failed") log.error("scrape failed")
  else log.info(`scrape completed: ${summary.articlesInserted} article(s) inserted`)
  log.printSummary(summary)
  return summary
}
