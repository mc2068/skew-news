import "server-only"

/** Prefixed console progress for one pipeline run (AGENTS.md section 9, run logging). */
export type RunLogger = {
  info: (message: string) => void
  warn: (message: string) => void
  error: (message: string) => void
  elapsedMs: () => number
  printSummary: (summary: object) => void
}

export function createRunLogger(scope: string): RunLogger {
  const startedAt = Date.now()
  const prefix = `[${scope}]`

  return {
    info: (message) => console.log(`${prefix} ${message}`),
    warn: (message) => console.warn(`${prefix} ⚠ ${message}`),
    error: (message) => console.error(`${prefix} ✖ ${message}`),
    elapsedMs: () => Date.now() - startedAt,
    printSummary: (summary) => console.log(`${prefix} summary\n${JSON.stringify(summary, null, 2)}`),
  }
}

/** Counts occurrences per reason, e.g. rejection reasons grouped by count. */
export function tally(counts: Record<string, number>, reason: string, amount = 1): void {
  counts[reason] = (counts[reason] ?? 0) + amount
}
