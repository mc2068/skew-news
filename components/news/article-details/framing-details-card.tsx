import { SidebarCard } from "@/components/news/article-details/sidebar-card"
import { Chip } from "@/components/ui/chip"
import type { ArticleAnalysisDetails } from "@/lib/news/article-details"

type FramingDetailsCardProps = {
  framingNotes: ArticleAnalysisDetails["framingNotes"]
  loadedTerms: ArticleAnalysisDetails["loadedTerms"]
}

function FramingDetailsCard({ framingNotes, loadedTerms }: FramingDetailsCardProps) {
  const notes = framingNotes
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)

  return (
    <SidebarCard title="Framing Details">
      <h3 className="mt-4 text-[13px] leading-[1.4] font-semibold text-text-primary">Framing Notes</h3>
      <div className="mt-2 space-y-2 type-body-sm text-text-secondary">
        {notes.map((note, index) => (
          <p key={index}>{note}</p>
        ))}
      </div>

      <h3 className="mt-5 text-[13px] leading-[1.4] font-semibold text-text-primary">Loaded Terms</h3>
      {loadedTerms.length > 0 ? (
        <ul className="mt-2 flex flex-wrap gap-2">
          {loadedTerms.map((term) => (
            <li key={term}>
              <Chip label={term} showIcon={false} className="h-7 text-[11px]" />
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 type-body-sm text-text-secondary">None detected</p>
      )}
    </SidebarCard>
  )
}

export { FramingDetailsCard }
export type { FramingDetailsCardProps }
