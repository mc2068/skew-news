import { z } from "zod"

import { requireAdminSecret } from "@/lib/api/admin-auth"
import { readJsonBody } from "@/lib/api/read-json-body"
import { SourceSelectionError, runManualScrape } from "@/lib/pipeline/manual-scrape"
import { MAX_PER_SOURCE_LIMIT } from "@/lib/scraping/limits"

export const maxDuration = 300

const bodySchema = z.strictObject({
  sourceNames: z.array(z.string().trim().min(1)).min(1).optional(),
  perSourceLimit: z.number().int().min(1).max(MAX_PER_SOURCE_LIMIT).optional(),
})

/** Manual scrape of active sources (AGENTS.md section 16). */
export async function POST(request: Request) {
  const denied = requireAdminSecret(request)
  if (denied) return denied

  const body = bodySchema.safeParse(await readJsonBody(request))
  if (!body.success) {
    return Response.json({ error: "Invalid request body", issues: z.flattenError(body.error) }, { status: 400 })
  }

  try {
    const summary = await runManualScrape(body.data)
    return Response.json(summary, { status: summary.status === "failed" ? 500 : 200 })
  } catch (error) {
    if (error instanceof SourceSelectionError) {
      return Response.json(
        { error: error.message, activeSources: error.activeSourceNames },
        { status: 400 },
      )
    }
    console.error("[scrape] run failed:", error instanceof Error ? error.message : error)
    return Response.json({ error: "Scrape failed" }, { status: 500 })
  }
}
