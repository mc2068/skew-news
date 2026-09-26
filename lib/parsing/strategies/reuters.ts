import { pathSegments } from "@/lib/parsing/url"
import type { ParserStrategy } from "@/lib/parsing/strategies/types"

// /world/china/how-trumps-diplomatic-week-exposed-limits-his-power-2026-09-25
// Bare section paths like /world/africa have no date suffix and are rejected.
const DATE_SUFFIX_PATTERN = /-\d{4}-\d{2}-\d{2}$/

export const reutersStrategy: ParserStrategy = {
  name: "reuters",
  isArticleUrl: (url) => pathSegments(url).length >= 2 && DATE_SUFFIX_PATTERN.test(url.pathname),
  bodySelectors: ['[data-testid^="paragraph-"]'],
  renderHomepage: true,
  renderArticle: true,
}
