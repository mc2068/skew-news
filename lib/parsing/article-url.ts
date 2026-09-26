import { getNonArticleReason, type NonArticleReason } from "@/lib/parsing/non-article"
import type { ParserStrategy } from "@/lib/parsing/strategies/types"
import { isSameSite, normalizeUrl } from "@/lib/parsing/url"

export type ArticleUrlCheck =
  | { ok: true; url: string }
  | { ok: false; reason: NonArticleReason | "invalid_url" | "other_site" | "not_article_pattern" }

/**
 * Candidate URL check (AGENTS.md sections 11–12): normalizes the URL, then applies the
 * same-site rule, the non-article reject list, and the source strategy. Strict when unsure.
 */
export function checkArticleUrl(raw: string, homepageUrl: string, strategy: ParserStrategy): ArticleUrlCheck {
  const normalized = normalizeUrl(raw, homepageUrl)
  if (!normalized) return { ok: false, reason: "invalid_url" }

  const url = new URL(normalized)
  const homepage = new URL(homepageUrl)
  if (!isSameSite(url, homepage, strategy.extraHosts)) return { ok: false, reason: "other_site" }

  const nonArticleReason = getNonArticleReason(url, homepage)
  if (nonArticleReason) return { ok: false, reason: nonArticleReason }
  if (!strategy.isArticleUrl(url)) return { ok: false, reason: "not_article_pattern" }

  return { ok: true, url: normalized }
}
