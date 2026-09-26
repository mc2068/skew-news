import { cn } from "@/lib/utils"
import { formatPercent } from "@/lib/format"

type BiasMeterProps = {
  left: number
  center: number
  right: number
  size?: "sm" | "md"
  showScale?: boolean
  className?: string
}

type Segment = {
  key: "left" | "center" | "right"
  label: string
  value: number
  className: string
}

/** Below this share of the bar, a segment shows only its number. */
const COMPACT_LABEL_THRESHOLD = 12

const clamp = (value: number) =>
  Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0

function BiasMeter({
  left,
  center,
  right,
  size = "md",
  showScale = false,
  className,
}: BiasMeterProps) {
  const segments: Segment[] = [
    { key: "left", label: "Left", value: clamp(left), className: "bg-bias-left text-white" },
    { key: "center", label: "Center", value: clamp(center), className: "bg-bias-center text-text-primary" },
    { key: "right", label: "Right", value: clamp(right), className: "bg-bias-right text-white" },
  ]
  const total = segments.reduce((sum, s) => sum + s.value, 0)
  const ariaLabel =
    total === 0
      ? "AI-estimated framing: unclear"
      : `AI-estimated framing: ${segments.map((s) => `${s.label} ${formatPercent(s.value)}`).join(", ")}`

  return (
    <div className={cn("w-full", className)}>
      <div
        role="img"
        aria-label={ariaLabel}
        className={cn(
          "flex w-full overflow-hidden rounded-sm font-medium",
          size === "md" ? "h-7 text-[13px]" : "h-[22px] text-[11px]"
        )}
      >
        {total === 0 ? (
          <div className="flex flex-1 items-center justify-center bg-bias-center text-text-secondary">
            Unclear
          </div>
        ) : (
          segments
            .filter((s) => s.value > 0)
            .map((s) => {
              const width = (s.value / total) * 100
              return (
                <div
                  key={s.key}
                  aria-hidden
                  style={{ width: `${width}%` }}
                  className={cn(
                    "flex min-w-0 items-center justify-center truncate px-1 leading-none whitespace-nowrap",
                    s.className
                  )}
                >
                  {width < COMPACT_LABEL_THRESHOLD
                    ? formatPercent(s.value)
                    : `${s.label} ${formatPercent(s.value)}`}
                </div>
              )
            })
        )}
      </div>
      {showScale && (
        <div aria-hidden className="mt-2 flex justify-between type-caption text-text-secondary">
          <span>0%</span>
          <span>50%</span>
          <span>100%</span>
        </div>
      )}
    </div>
  )
}

export { BiasMeter }
export type { BiasMeterProps }
