import "server-only"

import type { GoogleEmbeddingModelOptions } from "@ai-sdk/google"
import { embed } from "ai"

import type { AnalysisStopReason } from "@/lib/ai/analyze-article"
import { errorMessage, isQuotaError } from "@/lib/ai/errors"
import { getEmbeddingModel } from "@/lib/ai/gemini"
import { EMBEDDING_CALL_TIMEOUT_MS, EMBEDDING_DIMENSIONS, MAX_EMBEDDING_INPUT_CHARS } from "@/lib/ai/limits"
import type { RateLimiter } from "@/lib/ai/rate-limiter"

type EmbedArticleInput = { title: string; rawText: string }

type EmbedArticleOptions = {
  limiter: RateLimiter
  /** Checked before and after waiting for a request slot; a reason means "do not call the model". */
  stopReason: () => AnalysisStopReason | null
}

export type EmbeddingFailureReason = "invalid_embedding" | "model_error" | "quota_exceeded"

export type EmbedArticleResult =
  /** embedding is the pgvector text literal, e.g. "[0.1,0.2,…]". */
  | { status: "ok"; embedding: string }
  | { status: "failed"; reason: EmbeddingFailureReason; message: string }
  | { status: "stopped"; reason: AnalysisStopReason }

function buildEmbeddingInput({ title, rawText }: EmbedArticleInput): string {
  return `${title.trim()}\n\n${rawText.trim()}`.slice(0, MAX_EMBEDDING_INPUT_CHARS)
}

function isValidEmbedding(embedding: number[]): boolean {
  return embedding.length === EMBEDDING_DIMENSIONS && embedding.every(Number.isFinite)
}

/**
 * Embeds one article with gemini-embedding-001 at 1536 dimensions (AGENTS.md section 20).
 * One request, paced by the limiter; failures are not retried here.
 */
export async function embedArticle(
  input: EmbedArticleInput,
  { limiter, stopReason }: EmbedArticleOptions,
): Promise<EmbedArticleResult> {
  const stopBeforeWait = stopReason()
  if (stopBeforeWait) return { status: "stopped", reason: stopBeforeWait }
  await limiter.acquire()
  const stopAfterWait = stopReason()
  if (stopAfterWait) return { status: "stopped", reason: stopAfterWait }

  try {
    const { embedding } = await embed({
      model: getEmbeddingModel(),
      value: buildEmbeddingInput(input),
      providerOptions: {
        google: {
          outputDimensionality: EMBEDDING_DIMENSIONS,
          taskType: "SEMANTIC_SIMILARITY",
        } satisfies GoogleEmbeddingModelOptions,
      },
      // SDK retries would bypass the rate limiter; failed embeddings are backfilled next run.
      maxRetries: 0,
      abortSignal: AbortSignal.timeout(EMBEDDING_CALL_TIMEOUT_MS),
    })

    if (!isValidEmbedding(embedding)) {
      return {
        status: "failed",
        reason: "invalid_embedding",
        message: `Expected ${EMBEDDING_DIMENSIONS} finite values, got ${embedding.length}`,
      }
    }
    return { status: "ok", embedding: JSON.stringify(embedding) }
  } catch (error) {
    const reason = isQuotaError(error) ? "quota_exceeded" : "model_error"
    return { status: "failed", reason, message: errorMessage(error) }
  }
}
