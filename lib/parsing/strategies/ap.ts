import type { ParserStrategy } from "@/lib/parsing/strategies/types"

// /article/noreaster-storm-cape-cod-new-england-4057bec1ced5c4883d36c30c778df410
const ARTICLE_PATTERN = /^\/article\/[a-z0-9-]+-[0-9a-f]{32}$/

export const apStrategy: ParserStrategy = {
  name: "ap",
  isArticleUrl: (url) => ARTICLE_PATTERN.test(url.pathname),
  bodySelectors: [".RichTextStoryBody > p"],
}
