import { formatLongDate } from "@/lib/format"

type UtilityBarProps = {
  date: Date
}

function UtilityBar({ date }: UtilityBarProps) {
  return (
    <div className="bg-inverse text-[11px] leading-none text-bias-center">
      <div className="container-page flex h-7 items-center justify-end sm:justify-between">
        <p className="hidden sm:block">Balanced news coverage, powered by AI.</p>
        <time dateTime={date.toISOString()} className="text-white">
          {formatLongDate(date)}
        </time>
      </div>
    </div>
  )
}

export { UtilityBar }
export type { UtilityBarProps }
