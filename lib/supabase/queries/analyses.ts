import "server-only"

import { SupabaseQueryError, isUniqueViolation } from "@/lib/supabase/errors"
import { createServiceRoleClient } from "@/lib/supabase/server"
import type { ArticleAnalysisInsert } from "@/lib/supabase/types"

type InsertAnalysisResult = { status: "inserted"; id: string } | { status: "duplicate" }

/** Saves one validated analysis. An existing analysis for the article counts as a duplicate. */
export async function insertArticleAnalysis(
  analysis: ArticleAnalysisInsert,
): Promise<InsertAnalysisResult> {
  const { data, error } = await createServiceRoleClient()
    .from("article_analyses")
    .insert(analysis)
    .select("id")
    .single()

  if (isUniqueViolation(error)) return { status: "duplicate" }
  if (error) throw new SupabaseQueryError("insertArticleAnalysis", error)
  return { status: "inserted", id: data.id }
}

/** Stores the embedding for an existing analysis (embedding backfill, AGENTS.md section 20). */
export async function updateAnalysisEmbedding(articleId: string, embedding: string): Promise<void> {
  const { error } = await createServiceRoleClient()
    .from("article_analyses")
    .update({ embedding })
    .eq("article_id", articleId)

  if (error) throw new SupabaseQueryError("updateAnalysisEmbedding", error)
}
