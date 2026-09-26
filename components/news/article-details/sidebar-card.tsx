import * as React from "react"
import { Info } from "lucide-react"

import { FRAMING_DISCLAIMER } from "@/lib/news/framing"
import { cn } from "@/lib/utils"

type SidebarCardProps = {
  title: string
  children: React.ReactNode
  className?: string
}

/** Info icon whose tooltip reminds readers that framing is AI-estimated. */
function FramingInfoIcon({ className }: { className?: string }) {
  return (
    <span
      role="img"
      title={FRAMING_DISCLAIMER}
      aria-label={FRAMING_DISCLAIMER}
      className={cn("inline-flex shrink-0 text-text-primary", className)}
    >
      <Info aria-hidden className="size-4" strokeWidth={2} />
    </span>
  )
}

/** White bordered card with a title row and the framing info icon. */
function SidebarCard({ title, children, className }: SidebarCardProps) {
  return (
    <section className={cn("rounded-md border border-border bg-bg-primary p-5", className)}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="type-h3 text-text-primary">{title}</h2>
        <FramingInfoIcon />
      </div>
      {children}
    </section>
  )
}

export { FramingInfoIcon, SidebarCard }
export type { SidebarCardProps }
