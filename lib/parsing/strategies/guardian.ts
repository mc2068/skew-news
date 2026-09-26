import { pathSegments } from "@/lib/parsing/url"
import type { ParserStrategy } from "@/lib/parsing/strategies/types"

// /us-news/2026/sep/25/hurricane-nolo-hawaii (optionally a sub-section before the date).
const ARTICLE_PATTERN = /^\/[a-z-]+(\/[a-z-]+)?\/\d{4}\/[a-z]{3}\/\d{2}\/[a-z0-9-]+$/
// Shopping (/thefilter-us), interactives and crosswords are not normal articles.
const BLOCKED_FIRST_SEGMENT = /^(thefilter.*|crosswords|info|help|membership)$/
const BLOCKED_SEGMENTS = ["ng-interactive", "live", "video", "gallery", "audio", "picture", "series"]

export const guardianStrategy: ParserStrategy = {
  name: "guardian",
  isArticleUrl: (url) => {
    const segments = pathSegments(url)
    return (
      ARTICLE_PATTERN.test(url.pathname) &&
      !BLOCKED_FIRST_SEGMENT.test(segments[0] ?? "") &&
      !segments.some((segment) => BLOCKED_SEGMENTS.includes(segment))
    )
  },
  bodySelectors: [".article-body-commercial-selector p", '[data-gu-name="body"] p'],
}
