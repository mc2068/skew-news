import { z } from "zod"

import { MAX_ANALYSIS_ARTICLE_IDS, MAX_ANALYSIS_LIMIT } from "@/lib/ai/limits"
import { requireAdminSecret } from "@/lib/api/admin-auth"
import { readJsonBody } from "@/lib/api/read-json-body"
import { runAnalysis } from "@/lib/pipeline/analysis-pipeline"

export const maxDuration = 300

const bodySchema = z
  .strictObject({
    limit: z.number().int().min(1).max(MAX_ANALYSIS_LIMIT).optional(),
    articleIds: z.array(z.uuid()).min(1).max(MAX_ANALYSIS_ARTICLE_IDS).optional(),
  })
  .refine((body) => body.limit === undefined || body.articleIds === undefined, {
    message: "Send either limit or articleIds, not both",
  })

/** AI analysis of pending articles (AGENTS.md section 19). */
export async function POST(request: Request) {
  const denied = requireAdminSecret(request)
  if (denied) return denied

  const body = bodySchema.safeParse(await readJsonBody(request))
  if (!body.success) {
    return Response.json({ error: "Invalid request body", issues: z.flattenError(body.error) }, { status: 400 })
  }

  try {
    const summary = await runAnalysis(body.data)
    return Response.json(summary, { status: summary.status === "failed" ? 500 : 200 })
  } catch (error) {
    console.error("[analyze] run failed:", error instanceof Error ? error.message : error)
    return Response.json({ error: "Analysis failed" }, { status: 500 })
  }
}
