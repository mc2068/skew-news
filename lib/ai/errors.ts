import "server-only"

import { APICallError, RetryError } from "ai"

/** HTTP 429 from Gemini: request quota exhausted. */
export function isQuotaError(error: unknown): boolean {
  const cause = RetryError.isInstance(error) ? error.lastError : error
  return APICallError.isInstance(cause) && cause.statusCode === 429
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
