import * as cheerio from "cheerio"

import { MIN_CARD_LINK_TEXT_CHARS } from "@/lib/scraping/limits"
import type { ParserStrategy } from "@/lib/parsing/strategies/types"

/** Page chrome that never holds story cards: navigation, menus, headers, footers, sidebars. */
const CHROME_SELECTORS = [
  "nav",
  "header",
  "footer",
  "aside",
  "script",
  "style",
  "noscript",
  "template",
  "[role=navigation]",
  "[role=banner]",
  "[role=contentinfo]",
  "[role=menu]",
  "[hidden]",
  '[aria-hidden="true"]',
].join(",")

const CARD_LINK_SELECTORS = [
  "article a[href]",
  "h1 a[href]",
  "h2 a[href]",
  "h3 a[href]",
  "h4 a[href]",
  "a[href]:has(h2, h3, h4)",
  "a[href]",
]

/**
 * Visible story-card links from a homepage, in page order (AGENTS.md section 11).
 * Page chrome is removed first; a link must carry headline-length text to count as a card.
 * Returns raw hrefs; the candidate URL check filters and normalizes them.
 */
export function extractCandidateLinks(html: string, strategy: ParserStrategy): string[] {
  const $ = cheerio.load(html)
  $(CHROME_SELECTORS).remove()

  const hrefs: string[] = []
  const seen = new Set<string>()
  const selectors = [...(strategy.cardLinkSelectors ?? []), ...CARD_LINK_SELECTORS]

  for (const selector of selectors) {
    $(selector).each((_, element) => {
      const $link = $(element)
      const href = $link.attr("href")?.trim()
      if (!href || seen.has(href) || href.startsWith("#") || href.startsWith("javascript:")) return
      const text = $link.text().replace(/\s+/g, " ").trim() || ($link.attr("aria-label") ?? "").trim()
      if (text.length < MIN_CARD_LINK_TEXT_CHARS) return
      seen.add(href)
      hrefs.push(href)
    })
  }

  return hrefs
}
