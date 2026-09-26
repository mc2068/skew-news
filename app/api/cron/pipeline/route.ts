import { requireCronSecret } from "@/lib/api/cron-auth"
import { runCronPipeline } from "@/lib/pipeline/cron-pipeline"

// Vercel Hobby caps functions at 300 s; the pipeline's time budgets fit inside it.
export const maxDuration = 300

/** Vercel Cron only (AGENTS.md sections 14 and 18): scheduled processing, then AI analysis. */
export async function GET(request: Request) {
  const denied = requireCronSecret(request)
  if (denied) return denied

  try {
    const summary = await runCronPipeline()
    return Response.json(summary, { status: summary.status === "failed" ? 500 : 200 })
  } catch (error) {
    console.error("[cron] pipeline failed:", error instanceof Error ? error.message : error)
    return Response.json({ error: "Cron pipeline failed" }, { status: 500 })
  }
}
