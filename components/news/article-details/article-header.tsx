import Image from "next/image"
import { ExternalLink } from "lucide-react"

import { Button } from "@/components/ui/button"
import { estimateReadMinutes, formatMediumDate } from "@/lib/format"
import { isSafeExternalUrl } from "@/lib/news/framing"

type ArticleHeaderProps = {
  title: string
  sourceName: string
  publishedAt: string
  rawText: string
  originalUrl: string
  imageUrl: string
}

function MetaDivider() {
  return <span aria-hidden className="h-3 w-px bg-divider" />
}

function ArticleHeader({
  title,
  sourceName,
  publishedAt,
  rawText,
  originalUrl,
  imageUrl,
}: ArticleHeaderProps) {
  return (
    <header>
      <p className="text-[13px] leading-[1.4] font-medium text-text-primary">{sourceName}</p>

      <h1 className="mt-2 max-w-[34ch] text-[26px] leading-[1.2] font-bold tracking-[-0.01em] text-text-primary sm:type-h1">
        {title}
      </h1>

      <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-[13px] leading-none text-text-secondary">
        <span className="font-medium text-text-primary">{sourceName}</span>
        <MetaDivider />
        <time dateTime={publishedAt}>{formatMediumDate(publishedAt)}</time>
        <MetaDivider />
        <span>{estimateReadMinutes(rawText)} min read</span>

        {isSafeExternalUrl(originalUrl) && (
          <Button asChild variant="text" size="sm" className="h-auto basis-full justify-start text-[13px] sm:ml-auto sm:basis-auto">
            <a href={originalUrl} target="_blank" rel="noopener noreferrer">
              Read original
              <ExternalLink aria-hidden className="size-4" strokeWidth={2} />
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          </Button>
        )}
      </div>

      <div className="relative mt-6 aspect-[1.9/1] w-full overflow-hidden rounded-md bg-bg-secondary">
        <Image
          src={imageUrl}
          alt={title}
          fill
          unoptimized
          priority
          sizes="(min-width: 1024px) 820px, 100vw"
          className="object-cover"
        />
      </div>
    </header>
  )
}

export { ArticleHeader }
export type { ArticleHeaderProps }
