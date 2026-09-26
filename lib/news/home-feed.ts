import "server-only"

import type { FramingLabel, SentimentLabel } from "@/components/news/news-card"
import { firstOrSelf } from "@/lib/news/relations"
import { getHomeFeedArticles, type HomeFeedArticleRow } from "@/lib/supabase/queries/articles"

/** One analyzed article as shown on the home page (articles + sources + article_analyses). */
type HomeArticle = {
  id: string
  title: string
  imageUrl: string
  /** ISO timestamp */
  publishedAt: string
  sourceName: string
  sentimentLabel: SentimentLabel | null
  framingLabel: FramingLabel | null
  leftPercentage: number | null
  centerPercentage: number | null
  rightPercentage: number | null
  /** 0 to 1 */
  confidence: number | null
}

function toHomeArticle(row: HomeFeedArticleRow): HomeArticle | null {
  const source = firstOrSelf(row.sources)
  const analysis = firstOrSelf(row.article_analyses)
  if (!source || !analysis) return null

  return {
    id: row.id,
    title: row.title,
    imageUrl: row.image_url,
    publishedAt: row.published_at,
    sourceName: source.name,
    sentimentLabel: analysis.sentiment_label,
    framingLabel: analysis.bias_label,
    leftPercentage: analysis.left_percentage,
    centerPercentage: analysis.center_percentage,
    rightPercentage: analysis.right_percentage,
    confidence: analysis.confidence,
  }
}

/** Analyzed articles for the home page, newest first. */
async function getHomeArticles(): Promise<HomeArticle[]> {
  const rows = await getHomeFeedArticles()
  return rows.map(toHomeArticle).filter((article): article is HomeArticle => article !== null)
}

export { getHomeArticles }
export type { HomeArticle }
