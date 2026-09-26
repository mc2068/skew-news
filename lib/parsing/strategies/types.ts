/**
 * Source-specific parsing rules, selected by `sources.parser_strategy`.
 * Strategies match URL shapes only; source homepage URLs live in Supabase.
 */
export type ParserStrategy = {
  name: string
  /** Extra bare hosts (no `www.`) that count as the same site as the homepage. */
  extraHosts?: readonly string[]
  /** Source-specific article detail URL check (AGENTS.md section 12). */
  isArticleUrl: (url: URL) => boolean
  /** Extra selectors for homepage story-card links, tried with the generic ones. */
  cardLinkSelectors?: readonly string[]
  /** Article body paragraph selectors, tried before the generic ones. */
  bodySelectors?: readonly string[]
  /** Source boilerplate paragraphs to drop from the body. */
  junkParagraphPatterns?: readonly RegExp[]
  renderHomepage?: boolean
  renderArticle?: boolean
}
