import { pathSegments } from "@/lib/parsing/url"
import type { ParserStrategy } from "@/lib/parsing/strategies/types"

const DATE_PATH_PATTERN = /\/(19|20)\d{2}\/(0?[1-9]|1[0-2]|[a-z]{3})\/(0?[1-9]|[12]\d|3[01])\//i
const NUMERIC_ID_PATTERN = /(^|[-_/])\d{6,}($|[-_/.])/
const MIN_SLUG_WORDS = 4

function hasLongSlug(url: URL): boolean {
  const last = pathSegments(url).at(-1) ?? ""
  return last.split("-").filter(Boolean).length >= MIN_SLUG_WORDS
}

/** Fallback when a source has no parser strategy: date paths, numeric IDs, or long slugs. */
export const genericStrategy: ParserStrategy = {
  name: "generic",
  isArticleUrl: (url) =>
    pathSegments(url).length >= 1 &&
    (DATE_PATH_PATTERN.test(`${url.pathname}/`) ||
      (NUMERIC_ID_PATTERN.test(url.pathname) && hasLongSlug(url)) ||
      (pathSegments(url).length >= 2 && hasLongSlug(url))),
}
