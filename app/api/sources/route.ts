import { getActiveSources } from "@/lib/supabase/queries/sources"

/** Active sources available for scraping (AGENTS.md section 8). Read-only. */
export async function GET() {
  try {
    const sources = await getActiveSources()
    return Response.json({
      sources: sources.map((source) => ({
        name: source.name,
        listingUrl: source.listing_url,
        parserStrategy: source.parser_strategy,
      })),
    })
  } catch (error) {
    console.error("[sources] failed to load:", error instanceof Error ? error.message : error)
    return Response.json({ error: "Failed to load sources" }, { status: 500 })
  }
}
