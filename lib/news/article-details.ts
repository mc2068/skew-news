import "server-only"

import { cache } from "react"

import type { FramingLabel, SentimentLabel } from "@/components/news/news-card"
import { firstOrSelf } from "@/lib/news/relations"
import {
  getArticleById,
  getRelatedArticles as queryRelatedArticles,
  type ArticleByIdRow,
} from "@/lib/supabase/queries/articles"

/** Mirrors the article_analyses columns shown on the details page. */
type ArticleAnalysisDetails = {
  summary: string
  /** -1 to 1 */
  sentimentScore: number
  sentimentLabel: SentimentLabel
  framingLabel: FramingLabel
  leftPercentage: number
  centerPercentage: number
  rightPercentage: number
  /** 0 to 1 */
  confidence: number
  framingNotes: string
  loadedTerms: string[]
  disclaimer: string
  model: string
  /** ISO timestamp */
  analyzedAt: string
}

/** One article with its source and analysis (articles + sources + article_analyses). */
type ArticleDetails = {
  id: string
  title: string
  imageUrl: string
  /** ISO timestamp */
  publishedAt: string
  originalUrl: string
  sourceName: string
  rawText: string
  analysis: ArticleAnalysisDetails | null
  /** Server-only pgvector text form; never pass it to a client component. Null until embedded. */
  embedding: string | null
}

type RelatedArticle = {
  id: string
  title: string
  imageUrl: string
  sourceName: string
  /** ISO timestamp */
  publishedAt: string
}

function toAnalysisDetails(row: ArticleByIdRow): ArticleAnalysisDetails | null {
  const analysis = firstOrSelf(row.article_analyses)
  if (!analysis || !row.analyzed_at) return null

  return {
    summary: analysis.summary,
    sentimentScore: analysis.sentiment_score,
    sentimentLabel: analysis.sentiment_label,
    framingLabel: analysis.bias_label,
    leftPercentage: analysis.left_percentage,
    centerPercentage: analysis.center_percentage,
    rightPercentage: analysis.right_percentage,
    confidence: analysis.confidence,
    framingNotes: analysis.framing_notes,
    loadedTerms: analysis.loaded_terms,
    disclaimer: analysis.disclaimer,
    model: analysis.model,
    analyzedAt: row.analyzed_at,
  }
}

function toArticleDetails(row: ArticleByIdRow): ArticleDetails | null {
  const source = firstOrSelf(row.sources)
  if (!source) return null

  return {
    id: row.id,
    title: row.title,
    imageUrl: row.image_url,
    publishedAt: row.published_at,
    originalUrl: row.original_url,
    sourceName: source.name,
    rawText: row.raw_text,
    analysis: toAnalysisDetails(row),
    embedding: firstOrSelf(row.article_analyses)?.embedding ?? null,
  }
}

/**
 * One analyzed article with its analysis, or null when the id is unknown.
 * Cached per request so generateMetadata and the page share one lookup.
 */
const getArticleDetails = cache(async (id: string): Promise<ArticleDetails | null> => {
  const row = await getArticleById(id)
  return row ? toArticleDetails(row) : null
})

/**
 * Up to 5 analyzed articles nearest to this one by cosine similarity (AGENTS.md section 20).
 * Empty when the article has no embedding, or when the lookup fails, so the section stays hidden.
 */
async function getRelatedArticles(article: Pick<ArticleDetails, "id" | "embedding">): Promise<RelatedArticle[]> {
  if (!article.embedding) return []

  try {
    const rows = await queryRelatedArticles(article.id, article.embedding)
    return rows.map((row) => ({
      id: row.id,
      title: row.title,
      imageUrl: row.image_url,
      sourceName: row.source_name,
      publishedAt: row.published_at,
    }))
  } catch (error) {
    console.error("[news] related articles failed:", error instanceof Error ? error.message : error)
    return []
  }
}

export { getArticleDetails, getRelatedArticles }
export type { ArticleAnalysisDetails, ArticleDetails, RelatedArticle }
