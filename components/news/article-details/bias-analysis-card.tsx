import { SidebarCard } from "@/components/news/article-details/sidebar-card"
import { capitalize, formatPercent, formatSignedScore } from "@/lib/format"
import type { ArticleAnalysisDetails } from "@/lib/news/article-details"
import { framingColorClass } from "@/lib/news/framing"
import { cn } from "@/lib/utils"

type BiasAnalysisCardProps = {
  analysis: ArticleAnalysisDetails | null
}

type FramingRow = {
  label: string
  value: number
  valueClassName: string
  fillClassName: string
}

/** "Right 49%" for a side label; just "Mixed" / "Unclear" otherwise. */
function overallFraming(analysis: ArticleAnalysisDetails): string {
  const label = capitalize(analysis.framingLabel)
  const percentages = {
    left: analysis.leftPercentage,
    center: analysis.centerPercentage,
    right: analysis.rightPercentage,
  }
  if (analysis.framingLabel === "mixed" || analysis.framingLabel === "unclear") return label
  return `${label} ${formatPercent(percentages[analysis.framingLabel])}`
}

function BiasAnalysisCard({ analysis }: BiasAnalysisCardProps) {
  if (!analysis) {
    return (
      <SidebarCard title="Bias Analysis">
        <p className="mt-4 type-body-sm text-text-secondary">Analysis pending</p>
      </SidebarCard>
    )
  }

  const rows: FramingRow[] = [
    { label: "Left", value: analysis.leftPercentage, valueClassName: "text-bias-left", fillClassName: "bg-bias-left" },
    { label: "Center", value: analysis.centerPercentage, valueClassName: "text-text-primary", fillClassName: "bg-text-secondary/40" },
    { label: "Right", value: analysis.rightPercentage, valueClassName: "text-text-primary", fillClassName: "bg-bias-right" },
  ]

  return (
    <SidebarCard title="Bias Analysis">
      <h3 className="mt-4 text-[13px] leading-[1.4] font-semibold text-text-primary">Overall Framing</h3>
      <p className={cn("mt-1 text-[24px] leading-[1.2] font-bold", framingColorClass(analysis.framingLabel))}>
        {overallFraming(analysis)}
      </p>
      <p className="mt-1 type-body-sm text-text-secondary">
        AI-estimated · {formatPercent(analysis.confidence * 100)} confidence
      </p>

      <hr className="my-4 border-divider" />

      <ul className="flex flex-col gap-3 text-[13px] leading-none">
        {rows.map((row) => (
          <li key={row.label} className="grid grid-cols-[64px_48px_1fr] items-center">
            <span className="text-text-primary">{row.label}</span>
            <span className={row.valueClassName}>{formatPercent(row.value)}</span>
            <span aria-hidden className="h-1.5 overflow-hidden rounded-full bg-bias-center">
              <span
                className={cn("block h-full rounded-full", row.fillClassName)}
                style={{ width: `${Math.min(100, Math.max(0, row.value))}%` }}
              />
            </span>
          </li>
        ))}
      </ul>

      <hr className="my-4 border-divider" />

      <div className="flex items-center justify-between gap-3 text-[13px] leading-none">
        <span className="text-text-primary">Sentiment</span>
        <span className="text-text-primary">
          {capitalize(analysis.sentimentLabel)}{" "}
          <span className="text-text-secondary">({formatSignedScore(analysis.sentimentScore)})</span>
        </span>
      </div>

      <p className="mt-4 type-body-sm text-text-secondary">{analysis.disclaimer}</p>
    </SidebarCard>
  )
}

export { BiasAnalysisCard }
export type { BiasAnalysisCardProps }
