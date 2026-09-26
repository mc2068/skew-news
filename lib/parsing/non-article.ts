import { pathSegments } from "@/lib/parsing/url"

// The non-article reject list (AGENTS.md section 9) as URL path rules. Applied to every
// source before its parser strategy's own article URL check.

export type NonArticleReason =
  | "homepage"
  | "category_or_section"
  | "topic_or_tag"
  | "author"
  | "search"
  | "show_program_or_podcast"
  | "live"
  | "video_or_audio"
  | "game_or_quiz"
  | "product_or_shopping"
  | "corporate_or_support"
  | "newsletter_or_subscription"
  | "file"

const SEGMENT_RULES: ReadonlyArray<[NonArticleReason, readonly string[]]> = [
  ["category_or_section", ["category", "categories", "section", "sections", "hub", "series"]],
  ["topic_or_tag", ["topic", "topics", "tag", "tags", "subject", "subjects"]],
  ["author", ["author", "authors", "profile", "profiles", "people", "person", "contributors"]],
  ["search", ["search"]],
  [
    "show_program_or_podcast",
    ["show", "shows", "program", "programs", "programme", "programmes", "podcast", "podcasts", "sounds", "iplayer", "radio"],
  ],
  ["live", ["live", "live-news", "liveblog", "live-updates", "watch-live-news"]],
  ["video_or_audio", ["video", "videos", "watch", "audio", "gallery", "galleries", "in-pictures", "in_pictures", "transcripts"]],
  ["game_or_quiz", ["game", "games", "puzzles", "crosswords", "crossword", "quiz", "quizzes"]],
  ["product_or_shopping", ["shop", "shopping", "store", "deals", "coupons", "product", "products", "product-reviews", "buying-guide", "affiliate"]],
  [
    "corporate_or_support",
    ["about", "aboutthebbc", "careers", "jobs", "contact", "help", "support", "privacy", "privacy-policy", "terms", "terms-of-use", "cookies", "accessibility", "press-room", "ethics", "diversity", "corrections", "pages", "preference", "account", "login", "signin", "sign-in", "register"],
  ],
  ["newsletter_or_subscription", ["newsletter", "newsletters", "subscribe", "subscription", "subscriptions", "membership", "donate"]],
]

const FILE_EXTENSION_PATTERN = /\.(mp3|mp4|m4a|jpe?g|png|gif|webp|svg|pdf|xml|rss|json)$/i

/** Why a URL is on the non-article reject list, or null when it is not. */
export function getNonArticleReason(url: URL, homepage: URL): NonArticleReason | null {
  const segments = pathSegments(url)
  if (segments.length === 0 || url.pathname.replace(/\/+$/, "") === homepage.pathname.replace(/\/+$/, "")) {
    return "homepage"
  }
  if (FILE_EXTENSION_PATTERN.test(url.pathname)) return "file"

  for (const [reason, blocked] of SEGMENT_RULES) {
    if (segments.some((segment) => blocked.includes(segment))) return reason
  }
  return null
}
