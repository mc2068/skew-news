import "server-only"

import { timingSafeEqual } from "node:crypto"

export const ADMIN_SECRET_HEADER = "x-biasly-admin-secret"

function secretsMatch(provided: string, expected: string): boolean {
  const providedBuffer = Buffer.from(provided)
  const expectedBuffer = Buffer.from(expected)
  return providedBuffer.length === expectedBuffer.length && timingSafeEqual(providedBuffer, expectedBuffer)
}

/**
 * Admin secret check for action routes (AGENTS.md section 15).
 * Returns an error response to send back, or null when the request is authorized.
 */
export function requireAdminSecret(request: Request): Response | null {
  const expected = process.env.BIASLY_ADMIN_SECRET?.trim()
  if (!expected) {
    console.error("[auth] BIASLY_ADMIN_SECRET is not set. Add it to .env.local (see .env.example).")
    return Response.json({ error: "Server is not configured for admin actions" }, { status: 500 })
  }

  const provided = request.headers.get(ADMIN_SECRET_HEADER)?.trim()
  if (!provided || !secretsMatch(provided, expected)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 })
  }
  return null
}
