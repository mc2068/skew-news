import "server-only"

import { runScrapePipeline, type ScrapeRunSummary } from "@/lib/pipeline/scrape-pipeline"
import { DEFAULT_PER_SOURCE_LIMIT } from "@/lib/scraping/limits"
import { fetchPageHtml } from "@/lib/scraping/oxylabs-client"
import { writeLog } from "@/lib/supabase/queries/logs"
import { getActiveSources, getActiveSourcesByNames } from "@/lib/supabase/queries/sources"
import type { SourceRow } from "@/lib/supabase/types"

export type ManualScrapeInput = {
  sourceNames?: string[]
  perSourceLimit?: number
}

/** The requested sources are unknown or inactive, or no source is active at all. */
export class SourceSelectionError extends Error {
  readonly activeSourceNames: string[]

  constructor(message: string, activeSourceNames: string[]) {
    super(message)
    this.name = "SourceSelectionError"
    this.activeSourceNames = activeSourceNames
  }
}

/** Source selection (AGENTS.md section 8): the named active sources, or all active ones. */
export async function resolveSources(sourceNames: string[] | undefined): Promise<SourceRow[]> {
  if (!sourceNames) {
    const sources = await getActiveSources()
    if (sources.length === 0) throw new SourceSelectionError("No active sources in Supabase", [])
    return sources
  }

  const sources = await getActiveSourcesByNames(sourceNames)
  const found = new Set(sources.map((source) => source.name))
  const missing = sourceNames.filter((name) => !found.has(name))
  if (missing.length > 0) {
    const active = (await getActiveSources()).map((source) => source.name)
    throw new SourceSelectionError(`Unknown or inactive sources: ${missing.join(", ")}`, active)
  }
  return sources
}

async function recordRun(summary: ScrapeRunSummary): Promise<void> {
  const level = summary.status === "completed" ? "info" : summary.status === "failed" ? "error" : "warn"
  await writeLog({
    level,
    scope: "scrape",
    message: `Manual scrape ${summary.status}: ${summary.articlesInserted} inserted`,
    metadata: summary,
  })
  for (const source of summary.sources) {
    if (!source.error) continue
    await writeLog({
      level: "error",
      scope: "scrape",
      message: `Source failed: ${source.name}`,
      metadata: { source: source.name, error: source.error },
    })
  }
}

/** Manual scraping (AGENTS.md section 16): live Oxylabs homepage fetches, then the shared pipeline. */
export async function runManualScrape(input: ManualScrapeInput): Promise<ScrapeRunSummary> {
  const sources = await resolveSources(input.sourceNames)

  const summary = await runScrapePipeline({
    sources,
    perSourceLimit: input.perSourceLimit ?? DEFAULT_PER_SOURCE_LIMIT,
    getHomepageHtml: async (source, strategy) =>
      (await fetchPageHtml(source.listing_url, { render: strategy.renderHomepage })).html,
  })

  await recordRun(summary)
  return summary
}
