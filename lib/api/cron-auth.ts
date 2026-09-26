import "server-only"

import { timingSafeEqual } from "node:crypto"

function secretsMatch(provided: string, expected: string): boolean {
  const providedBuffer = Buffer.from(provided)
  const expectedBuffer = Buffer.from(expected)
  return providedBuffer.length === expectedBuffer.length && timingSafeEqual(providedBuffer, expectedBuffer)
}

/**
 * Vercel Cron check (AGENTS.md section 18): Vercel sends `Authorization: Bearer <CRON_SECRET>`
 * once CRON_SECRET is set in the project's environment variables. Skipped in local development.
 * Returns an error response to send back, or null when the request is authorized.
 */
export function requireCronSecret(request: Request): Response | null {
  if (process.env.NODE_ENV === "development") {
    console.warn("[cron] development mode: CRON_SECRET check skipped")
    return null
  }

  const expected = process.env.CRON_SECRET?.trim()
  const provided = request.headers.get("authorization")?.trim()
  if (!expected || !provided || !secretsMatch(provided, `Bearer ${expected}`)) {
    if (!expected) console.error("[cron] CRON_SECRET is not set in the deployment environment")
    return Response.json({ error: "Unauthorized" }, { status: 401 })
  }
  return null
}
