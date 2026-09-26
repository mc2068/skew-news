import { connection } from "next/server"

import { SiteFooter } from "@/components/layout/site-footer"
import { SiteHeader } from "@/components/layout/site-header"
import { UtilityBar } from "@/components/layout/utility-bar"
import { SourceChipRow } from "@/components/news/source-chip-row"
import { TopNewsCard } from "@/components/news/top-news-card"
import { getHomeArticles } from "@/lib/news/home-feed"

export default async function Home() {
  // Render per request so the date and relative times stay current.
  await connection()
  const now = new Date()
  const articles = await getHomeArticles()
  const sourceNames = [...new Set(articles.map((article) => article.sourceName))]

  return (
    <>
      <UtilityBar date={now} />
      <SiteHeader activeNav="home" />
      <SourceChipRow sourceNames={sourceNames} />

      <main className="container-page flex-1">
        <h1 className="mt-10 mb-6 type-h2 text-text-primary">Top News</h1>

        {articles.length === 0 ? (
          <p className="py-16 text-center type-body text-text-secondary">
            No analyzed articles yet. Check back soon.
          </p>
        ) : (
          <ul className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {articles.map((article) => (
              <li key={article.id}>
                <TopNewsCard
                  href={`/news/${article.id}`}
                  title={article.title}
                  imageUrl={article.imageUrl}
                  sourceName={article.sourceName}
                  publishedAt={article.publishedAt}
                  sentimentLabel={article.sentimentLabel}
                  framingLabel={article.framingLabel}
                  leftPercentage={article.leftPercentage}
                  centerPercentage={article.centerPercentage}
                  rightPercentage={article.rightPercentage}
                  confidence={article.confidence}
                  now={now.getTime()}
                />
              </li>
            ))}
          </ul>
        )}
      </main>

      <SiteFooter year={now.getFullYear()} />
    </>
  )
}
