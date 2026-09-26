import "server-only"

import { createGoogle, type GoogleProvider } from "@ai-sdk/google"

import { ANALYSIS_MODEL_ID, EMBEDDING_MODEL_ID } from "@/lib/ai/limits"

let provider: GoogleProvider | null = null

/** Gemini provider built from GEMINI_API_KEY. Server-only: the key never reaches the browser. */
function getGoogleProvider(): GoogleProvider {
  if (provider) return provider

  const apiKey = process.env.GEMINI_API_KEY?.trim()
  if (!apiKey) throw new Error("Missing GEMINI_API_KEY. Add it to .env.local (see .env.example).")

  provider = createGoogle({ apiKey })
  return provider
}

/** The language model used for article analysis. */
export function getAnalysisModel() {
  return getGoogleProvider()(ANALYSIS_MODEL_ID)
}

/** The embedding model used for related articles (AGENTS.md section 20). */
export function getEmbeddingModel() {
  return getGoogleProvider().embeddingModel(EMBEDDING_MODEL_ID)
}
