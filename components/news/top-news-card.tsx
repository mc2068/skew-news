import Image from "next/image"
import Link from "next/link"
import { Info } from "lucide-react"

import type { FramingLabel, SentimentLabel } from "@/components/news/news-card"
import { BiasMeter } from "@/components/ui/bias-meter"
import { capitalize, formatPercent, formatRelativeTime } from "@/lib/format"
import { cn } from "@/lib/utils"

type TopNewsCardProps = {
  title: string
  href: string
  imageUrl: string
  sourceName: string
  publishedAt: string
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

function buildMeta({
  framingLabel,
  confidence,
  sentimentLabel,
}: Pick<TopNewsCardProps, "framingLabel" | "confidence" | "sentimentLabel">): string[] {
  const parts: string[] = []
  if (framingLabel) parts.push(`AI-estimated: ${capitalize(framingLabel)}`)
  if (confidence != null) parts.push(`${formatPercent(confidence * 100)} confidence`)
  if (sentimentLabel) parts.push(`${capitalize(sentimentLabel)} sentiment`)
  return parts
}

/** Stacked card (image on top) used in the home page grid. */
function TopNewsCard({
  title,
  href,
  imageUrl,
  sourceName,
  publishedAt,
  sentimentLabel,
  framingLabel,
  leftPercentage,
  centerPercentage,
  rightPercentage,
  confidence,
  now,
  className,
}: TopNewsCardProps) {
  const hasFraming =
    leftPercentage != null && centerPercentage != null && rightPercentage != null
  const meta = buildMeta({ framingLabel, confidence, sentimentLabel })

  return (
    <article
      className={cn(
        "group relative flex h-full flex-col overflow-hidden rounded-md border border-border bg-card shadow-sm transition-shadow hover:shadow-md",
        className
      )}
    >
      <div className="relative aspect-video w-full overflow-hidden bg-bg-secondary">
        <Image
          src={imageUrl}
          alt=""
          fill
          unoptimized
          sizes="(min-width: 1024px) 33vw, (min-width: 768px) 50vw, 100vw"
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

      <div className="flex flex-1 flex-col gap-2 p-3">
        <p className="type-caption text-text-secondary">
          <span className="font-semibold text-text-primary">{sourceName}</span>
          <span aria-hidden> · </span>
          <time dateTime={publishedAt}>{formatRelativeTime(publishedAt, now)}</time>
        </p>

        <h3 className="line-clamp-3 text-[15px] leading-[1.3] font-semibold text-text-primary">
          <Link
            href={href}
            className="outline-none after:absolute after:inset-0 after:rounded-md focus-visible:underline"
          >
            {title}
          </Link>
        </h3>

        {hasFraming ? (
          <BiasMeter
            size="sm"
            left={leftPercentage}
            center={centerPercentage}
            right={rightPercentage}
            className="mt-1"
          />
        ) : (
          <p className="mt-1 type-caption text-text-secondary">Analysis pending</p>
        )}

        {meta.length > 0 && (
          <p className="mt-auto pt-2 type-caption text-text-secondary">{meta.join(" · ")}</p>
        )}
      </div>
    </article>
  )
}

export { TopNewsCard }
export type { TopNewsCardProps }
