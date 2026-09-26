import type { CheerioAPI } from "cheerio"

import {
  MIN_KEPT_PARAGRAPH_CHARS,
  SENTENCES_PER_SPLIT_PARAGRAPH,
  SPLIT_PARAGRAPH_THRESHOLD_CHARS,
} from "@/lib/scraping/limits"

// Article text cleanup (AGENTS.md section 13): saved raw_text must read like one article.

const JUNK_TAGS =
  "script, style, noscript, template, iframe, svg, form, button, nav, footer, aside, figure, figcaption, video, audio"

const JUNK_ATTRIBUTE_PATTERN =
  /(newsletter|subscri|sign-?up|related|recommend|most-?(viewed|read|popular)|trending|read-?more|load-?more|share|social|promo|advert|(^|[-_ ])ads?([-_ ]|$)|sponsor|outbrain|taboola|author-?bio|caption|comments?([-_ ]|$)|paywall|signin|cookie)/i

const JUNK_TEXT_PATTERNS: readonly RegExp[] = [
  /^(advertisement|sponsored|sign up|subscribe|click here|read more|load more|share this|follow us|watch:|listen:|download the|image caption|image source|getty images|copyright)/i,
  /^(related|most viewed|most read|more from|recommended)\b/i,
  /(function\s*\(|window\.|document\.|var\s+\w+\s*=|=>\s*\{)/,
  /[{};]\s*[a-z-]+\s*:\s*[^;]+;/i,
  /(error loading|javascript is (disabled|required)|enable javascript)/i,
]

const SENTENCE_PATTERN = /[^.!?]+[.!?]+["'”’)]*\s*|[^.!?]+$/g

/** Removes scripts, styles, ads, newsletter/related/share blocks and similar page furniture. */
export function removeJunkElements($: CheerioAPI): void {
  $(JUNK_TAGS).remove()
  $("[hidden], [aria-hidden='true'], [role=complementary], [role=navigation]").remove()

  $("[class], [id], [data-component], [data-testid]").each((_, element) => {
    const $element = $(element)
    const attributes = [
      $element.attr("class"),
      $element.attr("id"),
      $element.attr("data-component"),
      $element.attr("data-testid"),
    ].join(" ")
    if (!JUNK_ATTRIBUTE_PATTERN.test(attributes)) return
    // Never drop a wrapper that holds the article itself.
    if ($element.is("html, body, main, article") || $element.find("h1, article, main").length > 0) return
    $element.remove()
  })
}

function isMostlyUppercase(text: string): boolean {
  const letters = text.replace(/[^a-z]/gi, "")
  if (letters.length < 20) return false
  return letters.replace(/[^A-Z]/g, "").length / letters.length > 0.8
}

function isJunkParagraph(text: string, extraPatterns: readonly RegExp[]): boolean {
  return (
    text.length < MIN_KEPT_PARAGRAPH_CHARS ||
    isMostlyUppercase(text) ||
    [...JUNK_TEXT_PATTERNS, ...extraPatterns].some((pattern) => pattern.test(text))
  )
}

/** Splits one oversized paragraph into sentence groups so validation sees real paragraphs. */
function splitLargeParagraph(text: string): string[] {
  const sentences = text.match(SENTENCE_PATTERN)?.map((sentence) => sentence.trim()) ?? [text]
  const paragraphs: string[] = []
  for (let i = 0; i < sentences.length; i += SENTENCES_PER_SPLIT_PARAGRAPH) {
    paragraphs.push(sentences.slice(i, i + SENTENCES_PER_SPLIT_PARAGRAPH).join(" "))
  }
  return paragraphs
}

/** Normalizes whitespace, drops junk and duplicate paragraphs, splits a lone giant paragraph. */
export function cleanParagraphs(
  raw: readonly string[],
  extraJunkPatterns: readonly RegExp[] = [],
): string[] {
  const seen = new Set<string>()
  const cleaned: string[] = []

  for (const paragraph of raw) {
    const text = paragraph.replace(/\s+/g, " ").trim()
    if (seen.has(text) || isJunkParagraph(text, extraJunkPatterns)) continue
    seen.add(text)
    cleaned.push(text)
  }

  if (cleaned.length === 1 && cleaned[0].length > SPLIT_PARAGRAPH_THRESHOLD_CHARS) {
    return splitLargeParagraph(cleaned[0])
  }
  return cleaned
}
