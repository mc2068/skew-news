import * as cheerio from "cheerio"
import type { CheerioAPI } from "cheerio"
import { z } from "zod"

import type { ParserStrategy } from "@/lib/parsing/strategies/types"
import { cleanParagraphs, removeJunkElements } from "@/lib/parsing/text-cleanup"
import { MIN_MEANINGFUL_BODY_CHARS, MIN_MEANINGFUL_PARAGRAPHS } from "@/lib/scraping/limits"

export type ParsedArticle = {
  title: string | null
  canonicalUrl: string | null
  imageUrl: string | null
  /** ISO timestamp */
  publishedAt: string | null
  paragraphs: string[]
}

const ARTICLE_TYPES = [
  "NewsArticle",
  "Article",
  "ReportageNewsArticle",
  "AnalysisNewsArticle",
  "OpinionNewsArticle",
  "BlogPosting",
]
const GENERIC_BODY_SELECTORS = ['[itemprop="articleBody"] p', "article p", "main p"]
/** Allowed clock skew for published dates slightly in the future. */
const FUTURE_TOLERANCE_MS = 24 * 60 * 60 * 1000

const jsonLdNodeSchema = z.looseObject({
  "@type": z.union([z.string(), z.array(z.string())]).optional(),
  headline: z.string().optional(),
  datePublished: z.string().optional(),
  image: z.unknown().optional(),
})
type JsonLdNode = z.infer<typeof jsonLdNodeSchema>

const graphSchema = z.looseObject({ "@graph": z.array(z.unknown()) })

function flattenJsonLd(value: unknown): unknown[] {
  if (Array.isArray(value)) return value.flatMap(flattenJsonLd)
  const graph = graphSchema.safeParse(value)
  if (graph.success) return [value, ...flattenJsonLd(graph.data["@graph"])]
  return [value]
}

function findArticleJsonLd($: CheerioAPI): JsonLdNode | null {
  for (const script of $('script[type="application/ld+json"]').toArray()) {
    let parsed: unknown
    try {
      parsed = JSON.parse($(script).text())
    } catch {
      continue
    }
    for (const node of flattenJsonLd(parsed)) {
      const result = jsonLdNodeSchema.safeParse(node)
      if (!result.success) continue
      const types = [result.data["@type"] ?? []].flat()
      if (types.some((type) => ARTICLE_TYPES.includes(type))) return result.data
    }
  }
  return null
}

function jsonLdImageUrl(image: unknown): string | null {
  if (typeof image === "string") return image
  if (Array.isArray(image)) return image.length > 0 ? jsonLdImageUrl(image[0]) : null
  if (image && typeof image === "object" && "url" in image && typeof image.url === "string") {
    return image.url
  }
  return null
}

function meta($: CheerioAPI, selector: string): string | null {
  return $(selector).first().attr("content")?.trim() || null
}

function toAbsoluteHttpUrl(value: string | null | undefined, base: string): string | null {
  if (!value) return null
  try {
    const url = new URL(value, base)
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null
  } catch {
    return null
  }
}

function toIsoDate(value: string | null | undefined): string | null {
  if (!value) return null
  const time = Date.parse(value)
  if (Number.isNaN(time) || time > Date.now() + FUTURE_TOLERANCE_MS) return null
  return new Date(time).toISOString()
}

function extractPublishedAt($: CheerioAPI, jsonLd: JsonLdNode | null): string | null {
  const candidates = [
    jsonLd?.datePublished,
    meta($, 'meta[property="article:published_time"]'),
    meta($, 'meta[itemprop="datePublished"]'),
    meta($, 'meta[name="pubdate"]'),
    $("article time[datetime], main time[datetime]").first().attr("datetime"),
  ]
  for (const candidate of candidates) {
    const iso = toIsoDate(candidate)
    if (iso) return iso
  }
  return null
}

function extractTitle($: CheerioAPI, jsonLd: JsonLdNode | null): string | null {
  const candidates = [jsonLd?.headline, meta($, 'meta[property="og:title"]'), $("h1").first().text()]
  return candidates.map((value) => value?.replace(/\s+/g, " ").trim()).find(Boolean) ?? null
}

/** Body paragraphs from the first selector that meets the content gate, else the richest one. */
function extractParagraphs($: CheerioAPI, strategy: ParserStrategy): string[] {
  let best: string[] = []
  for (const selector of [...(strategy.bodySelectors ?? []), ...GENERIC_BODY_SELECTORS]) {
    const raw = $(selector)
      .toArray()
      .map((element) => $(element).text())
    const paragraphs = cleanParagraphs(raw, strategy.junkParagraphPatterns)
    const chars = paragraphs.join("").length
    if (paragraphs.length >= MIN_MEANINGFUL_PARAGRAPHS || chars >= MIN_MEANINGFUL_BODY_CHARS) {
      return paragraphs
    }
    if (chars > best.join("").length) best = paragraphs
  }
  return best
}

/** Reads title, canonical URL, image, published date and cleaned body from an article page. */
export function parseArticlePage(html: string, pageUrl: string, strategy: ParserStrategy): ParsedArticle {
  const $ = cheerio.load(html)
  const jsonLd = findArticleJsonLd($)

  // Metadata first: junk removal below strips headers and figures.
  const title = extractTitle($, jsonLd)
  const canonicalUrl = toAbsoluteHttpUrl(
    $('link[rel="canonical"]').attr("href")?.trim() || meta($, 'meta[property="og:url"]'),
    pageUrl,
  )
  const imageUrl = toAbsoluteHttpUrl(
    meta($, 'meta[property="og:image"]') ??
      jsonLdImageUrl(jsonLd?.image) ??
      meta($, 'meta[name="twitter:image"]'),
    pageUrl,
  )
  const publishedAt = extractPublishedAt($, jsonLd)

  removeJunkElements($)
  const paragraphs = extractParagraphs($, strategy)

  return { title, canonicalUrl, imageUrl, publishedAt, paragraphs }
}
