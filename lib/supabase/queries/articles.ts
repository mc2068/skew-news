import "server-only"

import { SupabaseQueryError, isUniqueViolation } from "@/lib/supabase/errors"
import { createServiceRoleClient } from "@/lib/supabase/server"
import type { ArticleInsert, PendingAnalysisArticleRow, RelatedArticleRow } from "@/lib/supabase/types"

export const HOME_FEED_LIMIT = 60
export const RELATED_ARTICLES_LIMIT = 5
/** AGENTS.md section 9: never pass more than 15 URLs to a single `.in()` filter. */
export const URL_CHECK_CHUNK_SIZE = 15

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const HOME_FEED_SELECT = `
  id, title, image_url, published_at,
  sources ( name, logo_url ),
  article_analyses!inner (
    sentiment_label, bias_label, left_percentage, center_percentage, right_percentage, confidence
  )
`

const ARTICLE_DETAILS_SELECT = `
  id, title, image_url, published_at, original_url, raw_text, analyzed_at,
  sources ( name ),
  article_analyses ( * )
`

/** Newest analyzed articles with source and analysis, for the home page. */
export async function getHomeFeedArticles(limit: number = HOME_FEED_LIMIT) {
  const { data, error } = await createServiceRoleClient()
    .from("articles")
    .select(HOME_FEED_SELECT)
    .not("analyzed_at", "is", null)
    .order("published_at", { ascending: false })
    .limit(limit)

  if (error) throw new SupabaseQueryError("getHomeFeedArticles", error)
  return data
}

export type HomeFeedArticleRow = Awaited<ReturnType<typeof getHomeFeedArticles>>[number]

/** One analyzed article with source and analysis, or null when the id is unknown or malformed. */
export async function getArticleById(id: string) {
  if (!UUID_PATTERN.test(id)) return null

  const { data, error } = await createServiceRoleClient()
    .from("articles")
    .select(ARTICLE_DETAILS_SELECT)
    .eq("id", id)
    .not("analyzed_at", "is", null)
    .maybeSingle()

  if (error) throw new SupabaseQueryError("getArticleById", error)
  return data
}

export type ArticleByIdRow = NonNullable<Awaited<ReturnType<typeof getArticleById>>>

function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = []
  for (let i = 0; i < items.length; i += size) chunks.push(items.slice(i, i + size))
  return chunks
}

/**
 * URL existence check (AGENTS.md section 9): which of the given URLs are already
 * stored as an original or canonical URL. Queries in chunks of at most 15.
 */
export async function getExistingArticleUrls(urls: string[]): Promise<Set<string>> {
  const supabase = createServiceRoleClient()
  const existing = new Set<string>()

  for (const urlChunk of chunk([...new Set(urls)], URL_CHECK_CHUNK_SIZE)) {
    const [byOriginal, byCanonical] = await Promise.all([
      supabase.from("articles").select("original_url").in("original_url", urlChunk),
      supabase.from("articles").select("canonical_url").in("canonical_url", urlChunk),
    ])

    if (byOriginal.error) throw new SupabaseQueryError("getExistingArticleUrls", byOriginal.error)
    if (byCanonical.error) throw new SupabaseQueryError("getExistingArticleUrls", byCanonical.error)

    for (const row of byOriginal.data) existing.add(row.original_url)
    for (const row of byCanonical.data) if (row.canonical_url) existing.add(row.canonical_url)
  }

  return existing
}

type InsertArticleResult = { status: "inserted"; id: string } | { status: "duplicate" }

/** Appends one validated article. A clash on original or canonical URL counts as a duplicate. */
export async function insertArticle(article: ArticleInsert): Promise<InsertArticleResult> {
  const { data, error } = await createServiceRoleClient()
    .from("articles")
    .insert(article)
    .select("id")
    .single()

  if (isUniqueViolation(error)) return { status: "duplicate" }
  if (error) throw new SupabaseQueryError("insertArticle", error)
  return { status: "inserted", id: data.id }
}

/**
 * Pending-analysis check (AGENTS.md sections 19 and 20): articles with no article_analyses row
 * (needs_analysis) or whose row has no embedding yet. Optionally limited to the given IDs.
 */
export async function getPendingAnalysisArticles(
  limit: number,
  articleIds?: string[],
): Promise<PendingAnalysisArticleRow[]> {
  const { data, error } = await createServiceRoleClient().rpc("get_pending_analysis_articles", {
    p_limit: limit,
    ...(articleIds ? { p_article_ids: articleIds } : {}),
  })

  if (error) throw new SupabaseQueryError("getPendingAnalysisArticles", error)
  return data
}

/** Which of the given IDs exist as articles. Malformed IDs are ignored. */
export async function getExistingArticleIds(ids: string[]): Promise<Set<string>> {
  const validIds = [...new Set(ids)].filter((id) => UUID_PATTERN.test(id))
  if (validIds.length === 0) return new Set()

  const { data, error } = await createServiceRoleClient().from("articles").select("id").in("id", validIds)

  if (error) throw new SupabaseQueryError("getExistingArticleIds", error)
  return new Set(data.map((row) => row.id))
}

/**
 * Stamps analyzed_at. Call only after the analysis and its embedding are saved.
 * With onlyIfUnset, an existing timestamp is kept (embedding backfill).
 */
export async function markArticleAnalyzed(id: string, { onlyIfUnset = false } = {}): Promise<void> {
  let query = createServiceRoleClient()
    .from("articles")
    .update({ analyzed_at: new Date().toISOString() })
    .eq("id", id)
  if (onlyIfUnset) query = query.is("analyzed_at", null)

  const { error } = await query
  if (error) throw new SupabaseQueryError("markArticleAnalyzed", error)
}

/**
 * Related articles (AGENTS.md section 20): analyzed articles nearest to the given embedding by
 * cosine distance, excluding the article itself. `embedding` is the stored pgvector text form.
 */
export async function getRelatedArticles(
  articleId: string,
  embedding: string,
  limit: number = RELATED_ARTICLES_LIMIT,
): Promise<RelatedArticleRow[]> {
  const { data, error } = await createServiceRoleClient().rpc("match_related_articles", {
    p_article_id: articleId,
    p_query_embedding: embedding,
    p_match_count: limit,
  })

  if (error) throw new SupabaseQueryError("getRelatedArticles", error)
  return data
}
