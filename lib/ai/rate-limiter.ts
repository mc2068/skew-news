/** Paces model request starts within one analysis run. */
export type RateLimiter = {
  /** Resolves when the caller may start its request. Callers are served in call order. */
  acquire: () => Promise<void>
}

/** Spaces request starts at least 60 s / requestsPerMinute apart. */
export function createRateLimiter(requestsPerMinute: number): RateLimiter {
  const intervalMs = 60_000 / requestsPerMinute
  let nextStartAt = 0

  return {
    acquire: async () => {
      const now = Date.now()
      const startAt = Math.max(now, nextStartAt)
      // Reserve the slot synchronously so concurrent callers get consecutive slots.
      nextStartAt = startAt + intervalMs
      const waitMs = startAt - now
      if (waitMs > 0) await new Promise<void>((resolve) => setTimeout(resolve, waitMs))
    },
  }
}
