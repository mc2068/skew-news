# Oxylabs Scraping Pipeline — biasly News

## Goal

Implement manual scraping end to end (AGENTS.md sections 8–13, 15, 16):

1. `POST /api/scrape`, protected by `x-biasly-admin-secret`, runs the **scrape-to-insert pipeline** (section 9) for the selected active sources.
2. Homepage and article detail HTML are fetched through the Oxylabs Web Scraper API (Realtime, `universal` source).
3. Homepage story-card links are extracted with Cheerio, filtered by the **non-article reject list** plus a source-specific article URL check, normalized, deduped and checked against Supabase with the existing **URL existence check**.
4. Detail pages are parsed, cleaned, validated by the **article content gate** (section 13) and appended to `articles`.
5. Neat console **run logging** during the run, a final summary object returned in the response and written to the `logs` table.
6. `GET /api/sources` lists active source names so the user can choose sources (section 8).
7. A seed SQL file adds real news source homepages and deactivates the placeholder source.

The pipeline core takes the homepage HTML from an injected provider, so the Scheduler task (section 18) can later reuse it with Oxylabs job results instead of a live fetch.

Out of scope: Oxylabs Scheduler, cron, AI analysis, pgvector, `GET /api/logs`, any UI change.

## Skills read

- `AGENTS.md`: sections 5 (layer separation), 7 (article fields), 8 (source selection), 9 (pipeline, shared rules, non-article reject list), 10–13 (storage, extraction, filtering, validation/cleanup), 14–17 (POST, admin secret, manual behavior, test output), 21–22 (security, env vars, checks).
- `.agents/skills/oxylabs-web-scraper/SKILL.md` **does not exist**. The Oxylabs skill in the repo is `.agents/skills/web-scraper-api/` (`SKILL.md`, `examples.md`, `sources.md`). Used from it:
  - `POST https://realtime.oxylabs.io/v1/queries`, HTTP Basic Auth with `OXY_WSA_USERNAME` / `OXY_WSA_PASSWORD`.
  - Body `{ "source": "universal", "url": "...", "render": "html"? }`; response `results[0].content` (HTML), `results[0].status_code`, `results[0].url`.
  - Errors: 400 invalid params, 401 auth, 403 denied, 429 rate limit. Rendered requests need client timeouts near 180 s.
- `.agents/skills/supabase/SKILL.md`: service role stays server-only; RLS already on; verify after changes; pin package versions.
- `node_modules/next/dist/docs/01-app/01-getting-started/15-route-handlers.md` and `.../route-segment-config/maxDuration.md`: route handlers use Web `Request`/`Response`; non-GET handlers are never cached; `export const maxDuration = <seconds>` sets the execution limit. `runtime` defaults to `nodejs` (Cheerio needs Node).

## Existing code inspected

- `lib/supabase/queries/articles.ts`: `getExistingArticleUrls(urls)` already implements the URL existence check (chunks of 15, original + canonical). `insertArticle(article)` returns `{ status: "inserted" | "duplicate" }`. Both reused as-is.
- `lib/supabase/queries/sources.ts`: `getActiveSources()`, `getActiveSourcesByNames(names)`. Reused as-is.
- `lib/supabase/queries/logs.ts`: `writeLog(entry)` never throws. Reused for the run summary and source errors.
- `lib/supabase/types.ts`: `SourceRow`, `ArticleInsert`. No type changes needed.
- `supabase/schema.sql`: `articles.image_url` and `published_at` are `not null`; `original_url` unique; partial unique index on `canonical_url`. No schema change needed.
- `proxy.ts`: Clerk middleware protects nothing; pipeline routes protect themselves with secrets.
- `package.json`: no `cheerio`; `zod` 4.x is present only as a transitive dependency.
- `.env.example`: already lists `OXY_WSA_*` and `BIASLY_ADMIN_SECRET`.
- **Live Supabase state (queried):** one active source, `My Source` → `https://www.example-news-site.com/` (placeholder), `parser_strategy` null. One article row exists. `.env.local` has Oxylabs credentials but **no `BIASLY_ADMIN_SECRET`**.

## Decisions / assumptions

1. **Seed sources (user approved "include seed SQL").** New file `supabase/seed-sources.sql`, idempotent (`on conflict (name) do update`), run once in the SQL Editor. It deactivates the placeholder (`update ... set is_active = false where listing_url = 'https://www.example-news-site.com/'`; the row is not deleted because articles may reference it). Seeded sources:

   | name | listing_url | parser_strategy |
   | --- | --- | --- |
   | BBC News | `https://www.bbc.com/news` | `bbc` |
   | NPR | `https://www.npr.org/` | `npr` |
   | The Guardian | `https://www.theguardian.com/us` | `guardian` |
   | Reuters | `https://www.reuters.com/` | `reuters` |
   | Fox News | `https://www.foxnews.com/` | `fox` |
   | AP News | `https://apnews.com/` | `ap` |

   Source URLs live only in this SQL file and in Supabase, never in scraping logic.
2. **Default selection (user approved):** all active sources, up to 5 inserted articles per source. The body may override with `sourceNames` and `perSourceLimit`.
3. **Detail pages are also fetched through Oxylabs** (not plain `fetch`), for anti-bot bypass and consistency.
4. **Rendering:** default no JS rendering (cheaper, faster). A strategy may set `renderHomepage: true` / `renderArticle: true`; start with Reuters homepage + article rendered, all others off. Adjust after manual testing if a source returns empty cards.
5. **Parser strategies** are small, typed modules keyed by `sources.parser_strategy`; `null` or unknown → `generic`. Each strategy provides: `isArticleUrl(url: URL): boolean`, optional `cardLinkSelectors`, optional `bodySelectors`, optional render flags. The shared non-article reject list runs **before** the strategy check for every source.
6. **Candidate budget:** stop a source once `perSourceLimit` articles are inserted; scrape at most `perSourceLimit * 3` detail pages per source so a run cannot loop forever on a bad source. Better fewer good articles than bad ones.
7. **Concurrency:** sources are processed sequentially; detail pages within a source 3 at a time. Oxylabs 429s get one retry after a short backoff; other failures are counted, not retried.
8. **URL normalization:** force `https`, lowercase host, drop hash, drop tracking params (`utm_*`, `fbclid`, `gclid`, `ocid`, `cmpid`, `at_*`, `taid`, etc.), drop trailing slash except root. Links are resolved against the homepage URL, and only same-site links are kept (same registrable host, e.g. `www.bbc.com`/`bbc.co.uk` allowed per strategy).
9. **Dedupe** at three points: within the run (in-memory set of normalized URLs), before detail scraping (`getExistingArticleUrls` on candidates), and after parsing (`getExistingArticleUrls` on the canonical URL, plus the unique-violation `duplicate` result from `insertArticle`).
10. **Metadata extraction order:** JSON-LD (`NewsArticle`/`Article`/`ReportageNewsArticle`, including `@graph`) → Open Graph / meta tags (`og:title`, `og:image`, `twitter:image`, `article:published_time`, `datePublished` itemprop) → `<time datetime>` inside the article. Canonical from `<link rel="canonical">` then `og:url`.
11. **Body extraction:** strategy `bodySelectors` first, then generic `article p`, `[itemprop=articleBody] p`, `main p`. Remove the section 13 junk before reading text. If only one large paragraph results, split on sentence boundaries into ~3–5 sentence paragraphs before validation. `raw_text` = paragraphs joined by `\n\n`.
12. **Validation (article content gate)** — reject reasons are fixed string codes so the summary can group them: `missing_published_date`, `missing_image`, `generic_title`, `non_article_canonical`, `insufficient_body`, `junk_body`, `fetch_failed`, `parse_failed`. Body passes with ≥3 meaningful paragraphs (≥ 60 chars each after cleanup) **or** ≥900 meaningful characters.
13. **Admin secret check** uses `crypto.timingSafeEqual` on equal-length buffers; missing env var → `500` with a clear server log (never echo the secret); missing/wrong header → `401`.
14. **Route timeout:** `export const maxDuration = 300` on `/api/scrape`. Each Oxylabs request uses an `AbortSignal.timeout(180_000)` for rendered and `60_000` for plain requests.
15. **Logs table:** write one `info` (or `error` for failed runs) row with scope `scrape` and the summary as `metadata`, plus one `error` row per source-level failure. Console output is the primary progress view.
16. **`GET /api/sources`** returns active sources `{ name, listingUrl, parserStrategy }`. It exposes no secrets and is read-only, so it has no admin secret (section 15 applies to mutating routes only).
17. **Packages:** add `cheerio` pinned exactly to `1.2.0` and `zod` pinned to the installed `4.6.5` as a direct dependency (used to validate the request body and parsed JSON-LD shapes).

## Files likely to change

- `package.json` / `package-lock.json` — add `cheerio@1.2.0`, `zod@4.6.5` (exact versions).
- **new** `supabase/seed-sources.sql`
- **new** `lib/scraping/limits.ts` — `DEFAULT_PER_SOURCE_LIMIT = 5`, `MAX_PER_SOURCE_LIMIT = 20`, `DETAIL_ATTEMPTS_MULTIPLIER = 3`, `DETAIL_CONCURRENCY = 3`, Oxylabs timeouts, min body thresholds.
- **new** `lib/scraping/oxylabs-client.ts` — `server-only`; `fetchPageHtml(url, { render })` → `{ html, finalUrl, statusCode }`; typed `OxylabsError`; one retry on 429; reads credentials lazily with a clear missing-env error.
- **new** `lib/parsing/url.ts` — `normalizeUrl`, `resolveCandidate`, `isSameSite`.
- **new** `lib/parsing/non-article.ts` — the shared **non-article reject list** as path/segment patterns (section, category, topic, tag, author, search, show, program, podcast, live, video-only, game, product/review/shopping, corporate/support/about/careers, newsletter/subscribe, account/login), plus `looksLikeHomepage`.
- **new** `lib/parsing/strategies/types.ts`, `index.ts` (`getParserStrategy(name)`), `generic.ts`, `bbc.ts`, `npr.ts`, `guardian.ts`, `reuters.ts`, `fox.ts`, `ap.ts`. Initial URL rules (to verify against real HTML during testing):
  - `bbc`: `/news/articles/<id>` or `/news/<slug>-<8+ digits>`; reject `/sport`, `/news/live/`, `/news/topics/`, `/programmes`, `/sounds`, `/iplayer`, `/weather`.
  - `npr`: `/<yyyy>/<mm>/<dd>/<id>/<slug>` (optionally `/sections/<x>/<yyyy>/...`); reject `/sections/<x>` alone, `/podcasts`, `/programs`, `/series`.
  - `guardian`: `/<section>/<yyyy>/<mon>/<dd>/<slug>`; reject `/live/` slugs, `/video/`, `/gallery/`, `/audio/`, `/thefilter*`, `/crosswords`.
  - `reuters`: `/<section>/.../<slug>-<yyyy>-<mm>-<dd>/`; reject bare section paths like `/world/africa`.
  - `fox`: `/<section>/<long-slug>` with ≥4 hyphenated words; reject `/shows/`, `/video`, `/live-news/`, `/games`, `/category/`, `/media/`, outbrain/partner hosts.
  - `ap`: `/article/<slug>-<32 hex>` ; reject `/hub/`, `/video/`, `/live/`.
  - `generic`: date-based paths, numeric IDs ≥6 digits, or slugs with ≥4 hyphenated words; stricter choice when unsure.
- **new** `lib/parsing/homepage-links.ts` — `extractCandidateLinks(html, source, strategy)`: removes `nav`, `header`, `footer`, `aside`, `[role=navigation]`, menus; collects `a[href]` inside story-card containers (`article`, strategy `cardLinkSelectors`, headline elements `h1–h4 a`, `a:has(h2,h3)`), requires non-empty link text; returns normalized, deduped URLs with per-URL reject reasons for the ones filtered out.
- **new** `lib/parsing/text-cleanup.ts` — strips scripts, styles, `noscript`, `iframe`, `figure figcaption`, ad/newsletter/subscription/related/most-viewed/share blocks (class/id/aria/data-attribute patterns), removes "Load more", share labels, JS error text, CSS-dump lines; collapses whitespace; splits single huge paragraphs.
- **new** `lib/parsing/article-page.ts` — `parseArticlePage(html, pageUrl, strategy)` → `ParsedArticle { title, canonicalUrl, imageUrl, publishedAt, paragraphs }` using decisions 10–11.
- **new** `lib/parsing/article-validation.ts` — `validateArticle(parsed, source, strategy)` → `{ ok: true, article: ArticleInsert } | { ok: false, reason: RejectReason }`.
- **new** `lib/pipeline/run-logger.ts` — `createRunLogger(scope)`: prefixed console lines (`[scrape] ...`), counters, rejection-reason tally, duration, `buildSummary()`.
- **new** `lib/pipeline/scrape-pipeline.ts` — `runScrapePipeline({ sources, perSourceLimit, getHomepageHtml })` returning a typed `ScrapeRunSummary`; one source failing never stops the others.
- **new** `lib/pipeline/manual-scrape.ts` — resolves sources (names or all active), wires `getHomepageHtml` to `fetchPageHtml`, writes the summary to `logs`.
- **new** `lib/api/admin-auth.ts` — `requireAdminSecret(request): Response | null`.
- **new** `app/api/scrape/route.ts` — thin `POST` handler.
- **new** `app/api/sources/route.ts` — thin `GET` handler.
- `AGENTS.md` is not edited in this task.

## Implementation requirements

### Pipeline (section 9 order, exactly)

For each selected source:

1. Log `source started`. Get homepage HTML via the injected `getHomepageHtml(source)`; on failure log a source-level error, count it, continue with the next source.
2. `extractCandidateLinks` → log `candidate links found: N`.
3. Apply non-article reject list, homepage check and `strategy.isArticleUrl` → log `candidates rejected before detail scrape: N` (with reasons).
4. Normalize + in-run dedupe, then `getExistingArticleUrls` → log `duplicates skipped: N`.
5. Scrape detail pages (concurrency 3, budget `perSourceLimit * 3`, stop when `perSourceLimit` inserted). Fetch URL = the candidate; if Oxylabs reports a different final URL, normalize it too.
6. `parseArticlePage` → `validateArticle`. The canonical URL must also pass the non-article list and `isArticleUrl` (else `non_article_canonical`); canonical already stored → count as duplicate.
7. `insertArticle` with `source_id`, `original_url` (normalized candidate), `canonical_url`, `title`, `image_url` (absolute https), `published_at` (ISO), `raw_text`. `analyzed_at` stays null. `duplicate` result → duplicates count.
8. Log per-source totals.

End of run: log `scrape completed` / `scrape failed` and print the summary object with `console.log` as formatted JSON.

### Summary object (returned by the route)

```ts
type ScrapeRunSummary = {
  status: "completed" | "completed_with_errors" | "failed"
  perSourceLimit: number
  sourcesChecked: number
  candidatesFound: number
  candidatesRejected: number
  duplicatesSkipped: number
  detailPagesScraped: number
  articlesInserted: number
  articlesRejected: number
  articlesFailed: number
  durationMs: number
  rejectionReasons: Record<string, number>
  sources: Array<{ name: string; inserted: number; rejected: number; failed: number; error?: string }>
}
```

`failed` = no source could be processed (e.g. all homepages failed) or setup failed; `completed_with_errors` = at least one source-level error.

### `POST /api/scrape`

- Headers: `x-biasly-admin-secret` required.
- Body (optional JSON; empty body allowed), validated with Zod:
  ```json
  { "sourceNames": ["BBC News", "NPR"], "perSourceLimit": 5 }
  ```
  `sourceNames` optional non-empty string array; `perSourceLimit` optional int 1–20.
- Unknown/inactive names → `400` listing the valid active names. No active sources → `400`.
- Invalid JSON/body → `400` with Zod issues flattened.
- Success → `200` with the summary (even `completed_with_errors`); `failed` → `500` with the summary.
- `export const maxDuration = 300`. Handler stays under ~30 lines; all logic lives in `lib/`.

### `GET /api/sources`

- Returns `{ sources: [{ name, listingUrl, parserStrategy }] }` for active sources only.

### Code standards

- Every `lib/scraping`, `lib/parsing`, `lib/pipeline`, `lib/api` module that touches env or network starts with `import "server-only"` (pure parsing modules may omit it but must never be imported by client components).
- No `any`. Explicit return types on exported functions. Small functions. Constants only in `limits.ts` / strategy files.
- No source URLs in TypeScript. Strategies match on URL paths/hosts patterns, not on stored homepage URLs.

## Security requirements

- Oxylabs credentials, service role key and admin secret are read only in server-only modules; nothing added to `NEXT_PUBLIC_*`.
- Admin secret compared in constant time; never logged, never in query strings, never in responses.
- `POST /api/scrape` rejects missing/invalid secrets with `401` before any DB or network call.
- Only `https`/`http` same-site links are fetched; no user-supplied URLs are accepted by the route (only source names).
- Error responses do not include stack traces or credentials.

## Acceptance criteria

- `supabase/seed-sources.sql` runs cleanly twice; afterwards six named sources are active and `My Source` is inactive.
- `GET /api/sources` lists the six active sources.
- `POST /api/scrape` without/with wrong header → `401`.
- `POST /api/scrape` with `{"sourceNames":["BBC News"],"perSourceLimit":2}` inserts at most 2 BBC articles, each with non-null image, published date, article-specific title and clean multi-paragraph `raw_text`.
- Running the same request again inserts 0 new duplicates (duplicates counted in `duplicatesSkipped`).
- No inserted row is a homepage, section, live, video, show, podcast or category page.
- The dev server terminal shows the step-by-step `[scrape]` log lines and a final summary; a `logs` row with scope `scrape` exists.
- One failing source (e.g. blocked) does not stop the others; the run reports `completed_with_errors`.
- `npm run typecheck`, `npm run lint`, `npm run build` pass.

## Checks to run

```bash
npm run typecheck
npm run lint
npm run build
```

Plus a live smoke test after implementation: one source, `perSourceLimit: 2`, then inspect the inserted rows in Supabase and tighten strategy rules if a source yields nothing or yields bad pages.

## Manual test steps (to share after implementation)

1. Add to `.env.local` (any long random string), then restart the dev server:
   ```
   BIASLY_ADMIN_SECRET=<your-long-random-secret>
   ```
2. Supabase Dashboard → SQL Editor → run `supabase/seed-sources.sql`.
3. `npm run dev` and keep that terminal visible — scrape progress is logged there.
4. List sources:
   ```bash
   curl http://localhost:3000/api/sources
   ```
5. Auth check (expect `401`):
   ```bash
   curl -i -X POST http://localhost:3000/api/scrape
   ```
6. Small run:
   ```bash
   curl -X POST http://localhost:3000/api/scrape \
     -H "Content-Type: application/json" \
     -H "x-biasly-admin-secret: <your-long-random-secret>" \
     -d '{"sourceNames":["BBC News"],"perSourceLimit":2}'
   ```
7. Full default run (all active sources, 5 each):
   ```bash
   curl -X POST http://localhost:3000/api/scrape \
     -H "x-biasly-admin-secret: <your-long-random-secret>"
   ```
8. Verify in SQL Editor:
   ```sql
   select s.name, a.title, a.original_url, a.published_at, length(a.raw_text) as chars
   from articles a join sources s on s.id = a.source_id
   order by a.scraped_at desc limit 30;

   select level, message, metadata, created_at from logs where scope = 'scrape' order by created_at desc limit 5;
   ```
9. Re-run step 6 and confirm `articlesInserted: 0` and `duplicatesSkipped > 0`.
10. Articles won't appear on the home page until AI analysis sets `analyzed_at` (next task: `POST /api/analyze`).
