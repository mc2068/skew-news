import type { ParsedArticle } from "@/lib/parsing/article-page"
import { checkArticleUrl } from "@/lib/parsing/article-url"
import type { ParserStrategy } from "@/lib/parsing/strategies/types"
import {
  MIN_MEANINGFUL_BODY_CHARS,
  MIN_MEANINGFUL_PARAGRAPH_CHARS,
  MIN_MEANINGFUL_PARAGRAPHS,
} from "@/lib/scraping/limits"
import type { ArticleInsert, SourceRow } from "@/lib/supabase/types"

export type ArticleRejectReason =
  | "missing_published_date"
  | "missing_image"
  | "generic_title"
  | "non_article_canonical"
  | "insufficient_body"
  | "junk_body"

export type ArticleValidation =
  | { ok: true; article: ArticleInsert }
  | { ok: false; reason: ArticleRejectReason }

const MIN_TITLE_CHARS = 15
const MIN_TITLE_WORDS = 3
const GENERIC_TITLE_PATTERN =
  /^(home|homepage|news|latest( news)?|top stories|breaking news|live|video|videos|podcasts?|topics?|sections?|search|page not found|404|not found|access denied|just a moment|subscribe|sign in|newsletters?)$/i
const LIVE_TITLE_PATTERN = /(^live[:\s]|\blive updates\b|\bas it happened\b|\blive blog\b)/i
/** A body with many paragraphs but few real ones is a headline list, not an article. */
const JUNK_BODY_MIN_PARAGRAPHS = 8
const JUNK_BODY_MEANINGFUL_RATIO = 0.3

function isGenericTitle(title: string, source: SourceRow): boolean {
  const normalized = title.toLowerCase().trim()
  const sourceName = source.name.toLowerCase()
  return (
    title.length < MIN_TITLE_CHARS ||
    title.split(/\s+/).length < MIN_TITLE_WORDS ||
    GENERIC_TITLE_PATTERN.test(title) ||
    LIVE_TITLE_PATTERN.test(title) ||
    normalized === sourceName ||
    normalized.startsWith(`${sourceName} |`)
  )
}

function checkBody(paragraphs: readonly string[]): ArticleRejectReason | null {
  const meaningful = paragraphs.filter((p) => p.length >= MIN_MEANINGFUL_PARAGRAPH_CHARS)
  const meaningfulChars = meaningful.join("").length

  if (
    paragraphs.length >= JUNK_BODY_MIN_PARAGRAPHS &&
    meaningful.length / paragraphs.length < JUNK_BODY_MEANINGFUL_RATIO
  ) {
    return "junk_body"
  }
  if (meaningful.length >= MIN_MEANINGFUL_PARAGRAPHS || meaningfulChars >= MIN_MEANINGFUL_BODY_CHARS) {
    return null
  }
  return "insufficient_body"
}

/**
 * Article content gate (AGENTS.md sections 9 and 13). `originalUrl` must already have
 * passed the candidate URL check; the canonical URL is checked the same way here.
 */
export function validateArticle(
  parsed: ParsedArticle,
  originalUrl: string,
  source: SourceRow,
  strategy: ParserStrategy,
): ArticleValidation {
  if (!parsed.publishedAt) return { ok: false, reason: "missing_published_date" }
  if (!parsed.imageUrl) return { ok: false, reason: "missing_image" }
  if (!parsed.title || isGenericTitle(parsed.title, source)) return { ok: false, reason: "generic_title" }

  let canonicalUrl: string | null = null
  if (parsed.canonicalUrl) {
    const canonical = checkArticleUrl(parsed.canonicalUrl, source.listing_url, strategy)
    if (!canonical.ok) return { ok: false, reason: "non_article_canonical" }
    canonicalUrl = canonical.url
  }

  const bodyProblem = checkBody(parsed.paragraphs)
  if (bodyProblem) return { ok: false, reason: bodyProblem }

  return {
    ok: true,
    article: {
      source_id: source.id,
      original_url: originalUrl,
      canonical_url: canonicalUrl,
      title: parsed.title,
      image_url: parsed.imageUrl,
      published_at: parsed.publishedAt,
      raw_text: parsed.paragraphs.join("\n\n"),
    },
  }
}
