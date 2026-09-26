import Image from "next/image"
import Link from "next/link"
import { Clock, Info, Tag } from "lucide-react"

import { BiasMeter } from "@/components/ui/bias-meter"
import { capitalize, formatPercent, formatRelativeTime } from "@/lib/format"
import { cn } from "@/lib/utils"

type SentimentLabel = "positive" | "neutral" | "negative"
type FramingLabel = "left" | "center" | "right" | "mixed" | "unclear"

type NewsCardProps = {
  title: string
  href: string
  imageUrl: string
  sourceName: string
  publishedAt: string
  summary?: string | null
  sentimentLabel?: SentimentLabel | null
  framingLabel?: FramingLabel | null
  leftPercentage?: number | null
  centerPercentage?: number | null
  rightPercentage?: number | null
  /** 0 to 1 */
  confidence?: number | null
  /** Reference time for relative dates; defaults to now. */
  now?: number
  className?: string
}

const FRAMING_DISCLAIMER = "Framing is AI-estimated, not objective truth."

function NewsCard({
  title,
  href,
  imageUrl,
  sourceName,
  publishedAt,
  summary,
  sentimentLabel,
  framingLabel,
  leftPercentage,
  centerPercentage,
  rightPercentage,
  confidence,
  now,
  className,
}: NewsCardProps) {
  const hasFraming =
    leftPercentage != null && centerPercentage != null && rightPercentage != null

  return (
    <article
      className={cn(
        "group relative flex flex-col gap-4 rounded-lg border border-border bg-card p-4 shadow-sm transition-shadow hover:shadow-md sm:flex-row sm:gap-6",
        className
      )}
    >
      <div className="relative aspect-video w-full shrink-0 overflow-hidden rounded-md bg-bg-secondary sm:aspect-[4/3] sm:w-[45%] sm:self-start">
        <Image
          src={imageUrl}
          alt=""
          fill
          unoptimized
          sizes="(min-width: 640px) 45vw, 100vw"
          className="object-cover"
        />
        <span
          role="img"
          title={FRAMING_DISCLAIMER}
          aria-label={FRAMING_DISCLAIMER}
          className="absolute top-2 right-2 z-10 flex size-7 items-center justify-center rounded-full bg-black/40 text-white"
        >
          <Info aria-hidden className="size-5" strokeWidth={2} />
        </span>
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <p className="text-[12px] leading-[1.4] font-medium text-text-primary">
          {sourceName}
          {sentimentLabel && (
            <>
              <span aria-hidden className="mx-1.5">•</span>
              <span className="text-text-secondary">{capitalize(sentimentLabel)} sentiment</span>
            </>
          )}
        </p>

        <h3 className="line-clamp-3 type-h3 text-text-primary">
          <Link href={href} className="outline-none after:absolute after:inset-0 after:rounded-lg focus-visible:underline">
            {title}
          </Link>
        </h3>

        {summary && <p className="line-clamp-2 type-body text-text-secondary">{summary}</p>}

        {hasFraming && (
          <BiasMeter
            size="sm"
            left={leftPercentage}
            center={centerPercentage}
            right={rightPercentage}
          />
        )}

        <div className="flex flex-wrap items-center gap-x-8 gap-y-2 type-body-sm text-text-secondary">
          <span className="inline-flex items-center gap-2">
            <Clock aria-hidden className="size-4" strokeWidth={2} />
            <time dateTime={publishedAt}>{formatRelativeTime(publishedAt, now)}</time>
          </span>
          {framingLabel && (
            <span className="inline-flex items-center gap-2">
              <Tag aria-hidden className="size-4" strokeWidth={2} />
              AI-estimated: {capitalize(framingLabel)}
              {confidence != null && ` · ${formatPercent(confidence * 100)} confidence`}
            </span>
          )}
        </div>
      </div>
    </article>
  )
}

export { NewsCard }
export type { FramingLabel, NewsCardProps, SentimentLabel }
