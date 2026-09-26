import type { ParserStrategy } from "@/lib/parsing/strategies/types"

// /news/articles/cqgmrr9ekr7ko, or legacy /news/world-europe-12345678.
// Sport, video, live, topic and programme pages are not news articles (AGENTS.md section 11).
const ARTICLE_PATTERNS = [/^\/news\/articles\/[a-z0-9]{8,}$/, /^\/news\/[a-z0-9_-]+-\d{8}$/]

export const bbcStrategy: ParserStrategy = {
  name: "bbc",
  extraHosts: ["bbc.co.uk"],
  isArticleUrl: (url) => ARTICLE_PATTERNS.some((pattern) => pattern.test(url.pathname)),
  bodySelectors: ['[data-component="text-block"] p'],
}
