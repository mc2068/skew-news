// Centralized scraping limits (AGENTS.md sections 16 and 21).

/** Valid articles inserted per source when the request does not say otherwise. */
export const DEFAULT_PER_SOURCE_LIMIT = 5
export const MAX_PER_SOURCE_LIMIT = 20

/** At most `perSourceLimit * DETAIL_ATTEMPTS_MULTIPLIER` detail pages are scraped per source. */
export const DETAIL_ATTEMPTS_MULTIPLIER = 3
/** Detail pages fetched in parallel within one source. */
export const DETAIL_CONCURRENCY = 3

export const OXYLABS_PLAIN_TIMEOUT_MS = 60_000
export const OXYLABS_RENDER_TIMEOUT_MS = 180_000
export const OXYLABS_RATE_LIMIT_BACKOFF_MS = 2_000

/** Article content gate (AGENTS.md section 13). */
export const MIN_MEANINGFUL_PARAGRAPH_CHARS = 60
export const MIN_MEANINGFUL_PARAGRAPHS = 3
export const MIN_MEANINGFUL_BODY_CHARS = 900
/** Shorter cleaned paragraphs are dropped from raw_text. */
export const MIN_KEPT_PARAGRAPH_CHARS = 20
/** A single paragraph longer than this is split on sentence boundaries. */
export const SPLIT_PARAGRAPH_THRESHOLD_CHARS = 1_200
export const SENTENCES_PER_SPLIT_PARAGRAPH = 4

/** Homepage links shorter than this are not headline card links. */
export const MIN_CARD_LINK_TEXT_CHARS = 20

/** Oxylabs Scheduler (AGENTS.md section 18): hourly homepage jobs per active source. */
export const OXYLABS_SCHEDULE_CRON = "0 * * * *"
/** New schedules stop after this many days; sync recreates expired ones. */
export const OXYLABS_SCHEDULE_LIFETIME_DAYS = 365
export const OXYLABS_SCHEDULER_TIMEOUT_MS = 30_000
/** Only jobs created this recently are considered; older results may have expired on Oxylabs. */
export const SCHEDULED_JOB_MAX_AGE_HOURS = 24

/** No new source or detail wave starts after this much of a manual process run (route maxDuration 300 s). */
export const SCHEDULED_SCRAPE_TIME_BUDGET_MS = 200_000
/** Cron pipeline (Vercel Hobby, 300 s): scrape budget, then analysis until the deadline. */
export const CRON_SCRAPE_TIME_BUDGET_MS = 120_000
/** Analysis stops starting batches this long after the cron run started. */
export const CRON_ANALYSIS_DEADLINE_MS = 200_000
/** Analysis always gets at least this much time, even after a slow scrape step. */
export const CRON_MIN_ANALYSIS_BUDGET_MS = 30_000
