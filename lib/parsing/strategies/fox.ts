import { pathSegments } from "@/lib/parsing/url"
import type { ParserStrategy } from "@/lib/parsing/strategies/types"

// /politics/supreme-court-blocks-missouri-from-using-new-congressional-map-2026-election
const MIN_SLUG_WORDS = 5
const BLOCKED_FIRST_SEGMENTS = ["story", "category", "shows", "video", "live-news", "games", "deals", "person", "official-polls", "apps-products"]

export const foxStrategy: ParserStrategy = {
  name: "fox",
  isArticleUrl: (url) => {
    const segments = pathSegments(url)
    return (
      segments.length === 2 &&
      !BLOCKED_FIRST_SEGMENTS.includes(segments[0]) &&
      segments[1].split("-").length >= MIN_SLUG_WORDS
    )
  },
  bodySelectors: [".article-body > p"],
  junkParagraphPatterns: [/^fox news flash top headlines/i, /^click here to/i, /^fox news digital's/i],
}
