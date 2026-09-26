import * as React from "react"
import { Plus } from "lucide-react"

import { cn } from "@/lib/utils"

type ChipProps = Omit<React.ComponentProps<"button">, "children"> & {
  label: string
  showIcon?: boolean
  /** Render as a <button>; otherwise a static <span>. */
  interactive?: boolean
}

function Chip({ label, showIcon = true, interactive = false, className, ...buttonProps }: ChipProps) {
  const classNames = cn(
    "inline-flex h-8 items-center gap-2 rounded-md bg-bg-secondary px-3 text-[13px] leading-none font-medium text-text-primary",
    interactive &&
      "cursor-pointer transition-colors outline-none hover:bg-bias-center focus-visible:ring-2 focus-visible:ring-ring/30",
    className
  )
  const content = (
    <>
      {label}
      {showIcon && <Plus aria-hidden className="size-4" strokeWidth={2} />}
    </>
  )

  if (!interactive) return <span className={classNames}>{content}</span>

  return (
    <button type="button" className={classNames} {...buttonProps}>
      {content}
    </button>
  )
}

export { Chip }
export type { ChipProps }
