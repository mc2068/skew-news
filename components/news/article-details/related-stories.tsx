import Image from "next/image"
import Link from "next/link"

import { formatMediumDate } from "@/lib/format"
import type { RelatedArticle } from "@/lib/news/article-details"
import { cn } from "@/lib/utils"

type RelatedStoriesProps = {
  articles: RelatedArticle[]
  className?: string
}

function RelatedStories({ articles, className }: RelatedStoriesProps) {
  if (articles.length === 0) return null

  return (
    <section aria-labelledby="related-stories" className={cn("border-t border-divider pt-6", className)}>
      <h2 id="related-stories" className="mb-4 text-[15px] leading-[1.3] font-semibold text-text-primary">
        Related Stories
      </h2>

      <ul className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
        {articles.map((article) => (
          <li key={article.id} className="group relative flex gap-3">
            <div className="relative aspect-[4/3] w-24 shrink-0 overflow-hidden rounded-sm bg-bg-secondary">
              <Image src={article.imageUrl} alt="" fill unoptimized sizes="96px" className="object-cover" />
            </div>
            <div className="flex min-w-0 flex-col gap-1">
              <p className="type-caption text-text-secondary">{article.sourceName}</p>
              <h3 className="line-clamp-2 text-[13px] leading-[1.35] font-semibold text-text-primary">
                <Link
                  href={`/news/${article.id}`}
                  className="outline-none after:absolute after:inset-0 group-hover:underline focus-visible:underline"
                >
                  {article.title}
                </Link>
              </h3>
              <time dateTime={article.publishedAt} className="type-caption text-text-secondary">
                {formatMediumDate(article.publishedAt)}
              </time>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

export { RelatedStories }
export type { RelatedStoriesProps }
