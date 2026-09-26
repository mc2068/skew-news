import { SidebarCard } from "@/components/news/article-details/sidebar-card"
import { formatMediumDate } from "@/lib/format"
import type { ArticleAnalysisDetails } from "@/lib/news/article-details"

type AiSummaryCardProps = {
  analysis: ArticleAnalysisDetails | null
}

function summaryLines(summary: string): string[] {
  return summary
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
}

function AiSummaryCard({ analysis }: AiSummaryCardProps) {
  if (!analysis) {
    return (
      <SidebarCard title="AI Summary">
        <p className="mt-4 type-body-sm text-text-secondary">Analysis pending</p>
      </SidebarCard>
    )
  }

  const lines = summaryLines(analysis.summary)

  return (
    <SidebarCard title="AI Summary">
      <p className="mt-1 type-caption text-text-secondary">
        Generated <time dateTime={analysis.analyzedAt}>{formatMediumDate(analysis.analyzedAt)}</time>
        <span aria-hidden> · </span>
        {analysis.model}
      </p>

      {lines.length > 1 ? (
        <ul className="mt-4 list-disc space-y-4 pl-4 type-body-sm text-text-primary">
          {lines.map((line, index) => (
            <li key={index}>{line}</li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 type-body-sm text-text-primary">{analysis.summary}</p>
      )}

      <p className="mt-5 type-caption text-text-secondary">AI summaries can make mistakes.</p>
    </SidebarCard>
  )
}

export { AiSummaryCard }
export type { AiSummaryCardProps }
