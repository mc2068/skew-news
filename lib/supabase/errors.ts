import type { PostgrestError } from "@supabase/supabase-js"

const UNIQUE_VIOLATION = "23505"

/** A failed Supabase query, labeled with where it happened. */
export class SupabaseQueryError extends Error {
  readonly code: string

  constructor(context: string, error: PostgrestError) {
    super(`${context}: ${error.message}`)
    this.name = "SupabaseQueryError"
    this.code = error.code
  }
}

/** True when an insert hit a unique constraint (a duplicate row). */
export function isUniqueViolation(error: PostgrestError | null): boolean {
  return error?.code === UNIQUE_VIOLATION
}
