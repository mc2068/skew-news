// Centralized AI analysis limits (AGENTS.md sections 19 and 21).

/** Gemini model used for article analysis; saved to article_analyses.model. */
export const ANALYSIS_MODEL_ID = "gemini-3.8-flash"

/** Articles analyzed per batch (and concurrently) when ANALYSIS_BATCH_SIZE is unset. */
export const DEFAULT_ANALYSIS_BATCH_SIZE = 5
export const MAX_ANALYSIS_BATCH_SIZE = 20

/** Request body bounds for POST /api/analyze. */
export const MAX_ANALYSIS_LIMIT = 500
export const MAX_ANALYSIS_ARTICLE_IDS = 50

/** Article text beyond this is cut before it is sent to the model. */
export const MAX_ANALYSIS_INPUT_CHARS = 20_000
/** Articles with less cleaned text are skipped, not sent to the model. */
export const MIN_ANALYSIS_TEXT_CHARS = 300

export const ANALYSIS_CALL_TIMEOUT_MS = 60_000
/** No new batch starts after this much of the run has elapsed (route maxDuration is 300 s). */
export const ANALYSIS_TIME_BUDGET_MS = 240_000

export const LOADED_TERMS_MAX = 10
export const LOADED_TERM_MAX_CHARS = 60

/** Gemini requests started per minute in one run (the free tier allows 5). */
export const DEFAULT_ANALYSIS_REQUESTS_PER_MINUTE = 5
export const MAX_ANALYSIS_REQUESTS_PER_MINUTE = 1000

/** Gemini embedding model (AGENTS.md section 20); stored in article_analyses.embedding. */
export const EMBEDDING_MODEL_ID = "gemini-embedding-001"
/** Must match the vector(1536) column in supabase/schema.sql. */
export const EMBEDDING_DIMENSIONS = 1536
/** Title + article opening beyond this is cut before embedding; keeps tokens per minute low. */
export const MAX_EMBEDDING_INPUT_CHARS = 2_000
export const EMBEDDING_CALL_TIMEOUT_MS = 30_000
/** Embedding requests started per minute in one run; the embedding model has its own quota. */
export const DEFAULT_EMBEDDING_REQUESTS_PER_MINUTE = 10
export const MAX_EMBEDDING_REQUESTS_PER_MINUTE = 1000

/** Integer env value clamped to 1..max, or the fallback when unset or invalid. */
function readClampedIntEnv(name: string, fallback: number, max: number): number {
  const parsed = Number.parseInt(process.env[name]?.trim() ?? "", 10)
  if (!Number.isFinite(parsed)) return fallback
  return Math.min(Math.max(parsed, 1), max)
}

/** ANALYSIS_BATCH_SIZE from the environment, clamped to 1..MAX_ANALYSIS_BATCH_SIZE. */
export function getAnalysisBatchSize(): number {
  return readClampedIntEnv("ANALYSIS_BATCH_SIZE", DEFAULT_ANALYSIS_BATCH_SIZE, MAX_ANALYSIS_BATCH_SIZE)
}

/** ANALYSIS_REQUESTS_PER_MINUTE from the environment, clamped to 1..MAX_ANALYSIS_REQUESTS_PER_MINUTE. */
export function getAnalysisRequestsPerMinute(): number {
  return readClampedIntEnv(
    "ANALYSIS_REQUESTS_PER_MINUTE",
    DEFAULT_ANALYSIS_REQUESTS_PER_MINUTE,
    MAX_ANALYSIS_REQUESTS_PER_MINUTE,
  )
}

/** EMBEDDING_REQUESTS_PER_MINUTE from the environment, clamped to 1..MAX_EMBEDDING_REQUESTS_PER_MINUTE. */
export function getEmbeddingRequestsPerMinute(): number {
  return readClampedIntEnv(
    "EMBEDDING_REQUESTS_PER_MINUTE",
    DEFAULT_EMBEDDING_REQUESTS_PER_MINUTE,
    MAX_EMBEDDING_REQUESTS_PER_MINUTE,
  )
}
