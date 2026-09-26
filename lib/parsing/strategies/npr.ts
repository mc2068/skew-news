import type { ParserStrategy } from "@/lib/parsing/strategies/types"

// /2026/09/25/nx-s1-5965797/strategic-petroleum-reserve-low-level-venezuela
const ARTICLE_PATTERN = /^\/\d{4}\/\d{2}\/\d{2}\/[a-z0-9-]+\/[a-z0-9-]+$/

export const nprStrategy: ParserStrategy = {
  name: "npr",
  isArticleUrl: (url) => ARTICLE_PATTERN.test(url.pathname),
  bodySelectors: ["#storytext > p"],
}
