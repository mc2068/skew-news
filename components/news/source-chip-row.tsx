import { Chip } from "@/components/ui/chip"

type SourceChipRowProps = {
  sourceNames: string[]
}

/** Static, horizontally scrollable row of the sources present in the feed. */
function SourceChipRow({ sourceNames }: SourceChipRowProps) {
  if (sourceNames.length === 0) return null

  return (
    <div className="border-b border-border bg-bg-primary">
      <ul
        aria-label="Sources in this feed"
        className="container-page flex gap-3 overflow-x-auto py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {sourceNames.map((name) => (
          <li key={name} className="shrink-0">
            <Chip label={name} showIcon={false} className="h-7 text-[11px]" />
          </li>
        ))}
      </ul>
    </div>
  )
}

export { SourceChipRow }
export type { SourceChipRowProps }
