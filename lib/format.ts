const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

/** Short relative time like "Just now", "5m ago", "2h ago", "3d ago", or a date past 7 days. */
export function formatRelativeTime(iso: string, now: number = Date.now()): string {
  const time = new Date(iso).getTime()
  if (Number.isNaN(time)) return ""

  const diff = Math.max(0, now - time)
  if (diff < MINUTE) return "Just now"
  if (diff < HOUR) return `${Math.floor(diff / MINUTE)}m ago`
  if (diff < DAY) return `${Math.floor(diff / HOUR)}h ago`
  if (diff < 7 * DAY) return `${Math.floor(diff / DAY)}d ago`

  return new Date(time).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  })
}

/** Rounds to a whole percent: 49.6 -> "50%". */
export function formatPercent(value: number): string {
  return `${Math.round(value)}%`
}

/** Long date like "Saturday, September 26, 2026". */
export function formatLongDate(date: Date): string {
  return date.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  })
}

/** Medium date like "May 31, 2026". */
export function formatMediumDate(iso: string): string {
  const time = new Date(iso).getTime()
  if (Number.isNaN(time)) return ""

  return new Date(time).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  })
}

const WORDS_PER_MINUTE = 230

/** Reading time in whole minutes, at least 1. */
export function estimateReadMinutes(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length
  return Math.max(1, Math.ceil(words / WORDS_PER_MINUTE))
}

/** Score with an explicit sign and 2 decimals: 0.05 -> "+0.05", -0.4 -> "−0.40". */
export function formatSignedScore(value: number): string {
  const fixed = Math.abs(value).toFixed(2)
  if (Number(fixed) === 0) return fixed
  return `${value > 0 ? "+" : "−"}${fixed}`
}

/** "neutral" -> "Neutral". */
export function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1)
}
