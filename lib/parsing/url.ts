const TRACKING_PARAM_PATTERN =
  /^(utm_.*|fbclid|gclid|dclid|msclkid|ocid|cmpid|taid|at_.*|mc_cid|mc_eid|ref|ref_src|src|smid|intcmp|ito|traffic_source)$/i

/** Host without a leading `www.`, lowercased. */
export function bareHost(url: URL): string {
  return url.hostname.toLowerCase().replace(/^www\./, "")
}

/**
 * Dedupe-safe URL form: https, lowercase host, no hash, no tracking params,
 * no trailing slash except the root. Returns null for non-http(s) or invalid URLs.
 */
export function normalizeUrl(raw: string, base?: string): string | null {
  let url: URL
  try {
    url = new URL(raw.trim(), base)
  } catch {
    return null
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null

  url.protocol = "https:"
  url.hostname = url.hostname.toLowerCase()
  url.hash = ""
  url.port = ""
  for (const key of [...url.searchParams.keys()]) {
    if (TRACKING_PARAM_PATTERN.test(key)) url.searchParams.delete(key)
  }
  if (url.pathname.length > 1) url.pathname = url.pathname.replace(/\/+$/, "")

  return url.toString()
}

/** True when `candidate` is on the homepage's site or one of the extra allowed hosts. */
export function isSameSite(candidate: URL, homepage: URL, extraHosts: readonly string[] = []): boolean {
  const host = bareHost(candidate)
  return host === bareHost(homepage) || extraHosts.includes(host)
}

/** Path split into lowercase, non-empty segments. */
export function pathSegments(url: URL): string[] {
  return url.pathname.toLowerCase().split("/").filter(Boolean)
}
