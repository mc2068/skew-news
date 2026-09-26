import type { FramingLabel } from "@/components/news/news-card"

const FRAMING_DISCLAIMER = "Framing is AI-estimated, not objective truth."

/** Text color for a framing label: left red, right blue, everything else neutral. */
function framingColorClass(label: FramingLabel): string {
  if (label === "left") return "text-bias-left"
  if (label === "right") return "text-bias-right"
  return "text-text-primary"
}

/** Only http(s) URLs are safe to render as links (guards against javascript: URLs). */
function isSafeExternalUrl(value: string): boolean {
  try {
    const { protocol } = new URL(value)
    return protocol === "http:" || protocol === "https:"
  } catch {
    return false
  }
}

export { FRAMING_DISCLAIMER, framingColorClass, isSafeExternalUrl }
