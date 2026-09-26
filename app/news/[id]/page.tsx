import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { connection } from "next/server"

import { SiteFooter } from "@/components/layout/site-footer"
import { SiteHeader } from "@/components/layout/site-header"
import { UtilityBar } from "@/components/layout/utility-bar"
import { AiSummaryCard } from "@/components/news/article-details/ai-summary-card"
import { ArticleBody } from "@/components/news/article-details/article-body"
import { ArticleHeader } from "@/components/news/article-details/article-header"
import { BiasAnalysisCard } from "@/components/news/article-details/bias-analysis-card"
import { BiasDistributionCard } from "@/components/news/article-details/bias-distribution-card"
import { FramingDetailsCard } from "@/components/news/article-details/framing-details-card"
import { RelatedStories } from "@/components/news/article-details/related-stories"
import { getArticleDetails, getRelatedArticles } from "@/lib/news/article-details"

const FALLBACK_DESCRIPTION = "Balanced news coverage, powered by AI."

export async function generateMetadata({ params }: PageProps<"/news/[id]">): Promise<Metadata> {
  await connection()
  const { id } = await params
  const article = await getArticleDetails(id)
  if (!article) return { title: "Article not found | biasly News" }

  const firstSummaryLine = article.analysis?.summary.split("\n").find((line) => line.trim())
  return {
    title: `${article.title} | biasly News`,
    description: firstSummaryLine?.trim() ?? FALLBACK_DESCRIPTION,
  }
}

export default async function NewsDetailsPage({ params }: PageProps<"/news/[id]">) {
  // Render per request so the date and stored data stay current.
  await connection()
  const { id } = await params
  const article = await getArticleDetails(id)
  if (!article) notFound()

  const { analysis } = article
  const related = analysis && article.embedding ? await getRelatedArticles(article) : []
  const now = new Date()

  return (
    <>
      <UtilityBar date={now} />
      <SiteHeader />

      <main className="container-page flex-1 pt-8 pb-4">
        <div className="grid gap-y-8 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-x-10">
          <article className="min-w-0">
            <ArticleHeader
              title={article.title}
              sourceName={article.sourceName}
              publishedAt={article.publishedAt}
              rawText={article.rawText}
              originalUrl={article.originalUrl}
              imageUrl={article.imageUrl}
            />
            <BiasDistributionCard analysis={analysis} />
            <ArticleBody rawText={article.rawText} />
          </article>

          <aside
            aria-label="AI analysis"
            className="flex flex-col gap-6 lg:col-start-2 lg:row-span-2 lg:row-start-1"
          >
            <BiasAnalysisCard analysis={analysis} />
            <AiSummaryCard analysis={analysis} />
            {analysis && (
              <FramingDetailsCard
                framingNotes={analysis.framingNotes}
                loadedTerms={analysis.loadedTerms}
              />
            )}
          </aside>

          <RelatedStories articles={related} className="min-w-0 lg:col-start-1" />
        </div>
      </main>

      <SiteFooter year={now.getFullYear()} />
    </>
  )
}
