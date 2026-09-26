import { FramingInfoIcon } from "@/components/news/article-details/sidebar-card"
import { BiasMeter } from "@/components/ui/bias-meter"
import { formatPercent } from "@/lib/format"
import type { ArticleAnalysisDetails } from "@/lib/news/article-details"

type BiasDistributionCardProps = {
  analysis: ArticleAnalysisDetails | null
}

function BiasDistributionCard({ analysis }: BiasDistributionCardProps) {
  return (
    <section className="mt-6 rounded-md border border-border bg-bg-primary p-4">
      <div className="flex items-center gap-2">
        <h2 className="text-[13px] leading-[1.4] font-semibold text-text-primary">Bias Distribution</h2>
        <FramingInfoIcon />
      </div>

      {analysis ? (
        <>
          <BiasMeter
            size="md"
            left={analysis.leftPercentage}
            center={analysis.centerPercentage}
            right={analysis.rightPercentage}
            className="mt-3"
          />
          <p className="mt-3 text-[13px] leading-[1.4] font-medium text-text-primary">
            AI-estimated · {formatPercent(analysis.confidence * 100)} confidence
          </p>
        </>
      ) : (
        <p className="mt-3 type-body-sm text-text-secondary">Analysis pending</p>
      )}
    </section>
  )
}

export { BiasDistributionCard }
export type { BiasDistributionCardProps }
