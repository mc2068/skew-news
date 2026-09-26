import { z } from "zod"

import { requireAdminSecret } from "@/lib/api/admin-auth"
import { readJsonBody } from "@/lib/api/read-json-body"
import { SourceSelectionError } from "@/lib/pipeline/manual-scrape"
import { processScheduledResults } from "@/lib/pipeline/scheduled-processing"
import { MAX_PER_SOURCE_LIMIT, SCHEDULED_SCRAPE_TIME_BUDGET_MS } from "@/lib/scraping/limits"

export const maxDuration = 300

const bodySchema = z.strictObject({
  sourceNames: z.array(z.string().trim().min(1)).min(1).optional(),
  perSourceLimit: z.number().int().min(1).max(MAX_PER_SOURCE_LIMIT).optional(),
})

/** Manual processing of completed Oxylabs scheduled jobs (AGENTS.md section 18). */
export async function POST(request: Request) {
  const denied = requireAdminSecret(request)
  if (denied) return denied

  const body = bodySchema.safeParse(await readJsonBody(request))
  if (!body.success) {
    return Response.json({ error: "Invalid request body", issues: z.flattenError(body.error) }, { status: 400 })
  }

  try {
    const summary = await processScheduledResults({ ...body.data, timeBudgetMs: SCHEDULED_SCRAPE_TIME_BUDGET_MS })
    return Response.json(summary, { status: summary.status === "failed" ? 500 : 200 })
  } catch (error) {
    if (error instanceof SourceSelectionError) {
      return Response.json({ error: error.message, activeSources: error.activeSourceNames }, { status: 400 })
    }
    console.error("[scheduler] processing failed:", error instanceof Error ? error.message : error)
    return Response.json({ error: "Scheduled processing failed" }, { status: 500 })
  }
}
