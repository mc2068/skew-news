# News Details Page UI — biasly News

## Goal

Build the article details page (`/news/[id]`) from the attached reference. The page has the utility bar, the header, an article column (eyebrow, title, meta row, hero image, bias distribution card, article body, related stories) and a right sidebar (Bias Analysis, AI Summary, and a Framing Details card that takes the place of the reference's Source Breakdown), followed by the footer.

It shows the full stored analysis for one article, as AGENTS.md section 19 requires: summary, sentiment, framing percentages, confidence, framing notes, loaded terms and disclaimer. It also shows a Related Articles section (section 20).

This task is UI only. Supabase is **not installed yet** (`@supabase/*` is absent and there is no `lib/supabase/`). As on the home page, the page reads from a typed, server-only data seam backed by clearly marked sample data. The Supabase task will later swap in real queries (`getArticleById`, `getRelatedArticles`) without changing the UI.

## Skills read

- `AGENTS.md`: sections 5 (UI shows stored data only), 7 (article and analysis fields), 19 (details page contents, AI-estimated framing) and 20 (related articles, up to 5, hidden without an embedding)
- `prompts/design-system.md` and `prompts/home-page-ui.md`, for tokens, components and the data-seam pattern
- `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/dynamic-routes.md` and `page.md`: `params` is a **Promise** and must be awaited; the global `PageProps<'/news/[id]'>` helper types it
- `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/generate-metadata.md`, `not-found.md` and `connection.md`
- Project skills (clerk / supabase / oxylabs / ai-sdk) don't apply here. The Supabase queries belong to a separate task.

## Existing code inspected

- `app/page.tsx`: renders `UtilityBar`, `SiteHeader`, `SourceChipRow`, the grid and `SiteFooter`. It calls `await connection()` for per-request dates. Cards link to `/news/{id}`, which currently returns 404.
- `lib/news/home-feed.ts`: the `HomeArticle` type and 12 `SAMPLE_ARTICLES` (`sample-1` … `sample-12`, relative `hoursAgo`, placeholder image).
- `components/layout/site-header.tsx`: the Home nav item always has `aria-current="page"` and the underline. This must become conditional so the details page doesn't mark Home as current.
- `components/layout/utility-bar.tsx` and `site-footer.tsx`: reused as they are.
- `components/ui/bias-meter.tsx`: `md` is 28px tall, segments sit flush, and each label reads "Left 20%". It matches the reference's Bias Distribution bar.
- `components/ui/chip.tsx`: a static chip, used here for loaded terms.
- `components/ui/button.tsx`: the `secondary` / `outline` variants.
- `components/news/news-card.tsx`: exports `FramingLabel` and `SentimentLabel`.
- `lib/format.ts`: `formatRelativeTime`, `formatPercent`, `formatLongDate` and `capitalize`.
- `app/globals.css`: tokens, `type-*` utilities and `container-page`.

## Visual interpretation of the reference

The reference canvas is about 863px wide, so its measurements are scaled to the 1280px `container-page`. Tokens only, with no raw hex values. The page background is `surface`, and cards use `bg-bg-primary` with a 1px `border` and `rounded-md`.

### Page grid
- `<main className="container-page flex-1 pt-8 pb-4">` holds a grid: 1 column on mobile, and `lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-x-10` from `lg` up, with `gap-y-8`.
- It has three grid children, placed so the mobile order is **article → sidebar → related**:
  1. `<article>`: column 1, row 1
  2. `<aside>`: column 2, `lg:row-span-2 lg:row-start-1 lg:col-start-2`, stacks its cards with `gap-6`
  3. Related Stories `<section>`: column 1, row 2

### 1. Article header
- **Eyebrow** (13px, text-primary, weight 500) shows the source name. The reference shows "Politics · United States", but we don't store category or region.
- **Title** `h1`: `type-h1` (32px/700/1.2) from `sm` up and 26px on mobile, `mt-2`, with a max width of about 34ch so it wraps like the reference.
- **Meta row** (`mt-4`, 13px text-secondary, items separated by 1px vertical `divider` rules 12px tall with `gap-3`):
  - "{Source name}" in text-primary weight 500. It replaces "By David Morgan", because we don't store authors.
  - The published date as "May 31, 2026" in a `<time>` element.
  - "{n} min read", computed from the word count of `raw_text`.
  - Right-aligned (`ml-auto`, and it wraps below on mobile): **"Read original"** as a `text` variant button with an `ExternalLink` 16px icon. It links to `original_url` with `target="_blank" rel="noopener noreferrer"`. It replaces Save / Share / "…", because those features don't exist.

### 2. Hero image
- `mt-6`, full column width, `aspect-[1.9/1]` to match the reference's about 530×280 frame, `rounded-md`, `overflow-hidden`, `bg-bg-secondary`, and `next/image` with `fill`, `unoptimized`, `priority` and `object-cover`.
- The reference's caption and photo credit are **omitted**, because we don't store them.

### 3. Bias Distribution card
- `mt-6`, a white card with `p-4`.
- Header row: "Bias Distribution" (13px/600) plus a 16px `Info` icon whose `title` and `aria-label` read "Framing is AI-estimated, not objective truth."
- `BiasMeter size="md"` with the stored percentages, `mt-3`.
- Footer line (`mt-3`, 13px, text-primary weight 500): "AI-estimated · {n}% confidence". It replaces "12 sources", because we don't do multi-source aggregation.
- When analysis is missing, the card shows "Analysis pending" in text-secondary instead of the meter.

### 4. Article body
- `mt-8`, with the `raw_text` split on blank lines (`\n\n`, or single `\n` when no blank lines exist) into `<p>` elements. Paragraphs use `type-body-lg` (16px/1.6), text-primary, and `space-y-5`.
- Line length: the body follows the column width, the same as the reference, with no extra max-width.

### 5. Related Stories
- A 1px `divider` top border, `pt-6`, and a heading "Related Stories" (15px/600) with `mb-4`.
- Grid: 1 column on mobile, `sm:grid-cols-2`, `gap-x-6 gap-y-5`.
- Each item is a horizontal mini card with no border or background, like the reference:
  - Thumbnail: 96×72 (`w-24 aspect-[4/3]`), `rounded-sm`, `object-cover`.
  - Text stack (`gap-1`): the eyebrow is the source name (11px text-secondary), the title is 13px/600 text-primary with `line-clamp-2`, and the meta is the date "May 29, 2026" (11px text-secondary).
  - The whole item is a link to `/news/{id}` (title link with an `after:absolute after:inset-0` overlay), and the title underlines on hover.
- It shows **up to 5** items, as AGENTS.md section 20 requires. The reference shows 6, but the rule wins. The **whole section is hidden** when there are no related articles. In production that happens when the current article has no embedding.

### 6. Sidebar card: Bias Analysis
- A white card with `p-5`. The title row reads "Bias Analysis" (`type-h3` 20px/600) with an `Info` icon on the right (same disclaimer tooltip).
- "Overall Framing" (13px/600, `mt-4`). The reference's word "Bias" is kept only in the card title.
- The large value (24px/700) is "{Label} {n}%", where n is the percentage of the label's side. Color follows the label: right is `text-bias-right`, left is `text-bias-left`, and center / mixed / unclear use `text-text-primary`. For mixed or unclear it shows the label only, e.g. "Mixed" or "Unclear", with no percentage.
- Sub line (13px, `text-bias-right` in the reference, but we use **text-secondary** because it isn't a link): "AI-estimated · {n}% confidence".
- A divider (`my-4`).
- Three rows (`gap-3`), each a grid of `[64px_48px_1fr]`:
  - The label (13px text-primary), the percentage (13px, colored `text-bias-left` for Left and text-primary otherwise, matching the reference), and a mini bar: a 6px-tall `rounded-full bg-bias-center` track with a fill whose width equals the percentage (`bg-bias-left`, `bg-text-secondary/40` for center, `bg-bias-right`). The reference's center fill is white on gray. We use a visible neutral so the value can be read.
- A divider, then a **Sentiment** row: "Sentiment" (13px text-primary) on the left and "{Label} ({score with sign, 2 decimals})" on the right, e.g. "Neutral (+0.05)". The reference doesn't have this, but section 19 requires it.
- The explanation paragraph (13px/1.6 text-secondary, `mt-4`) is the stored **disclaimer** text. It replaces "Our analysis is based on…".
- The reference's "How We Analyze Bias" button is **omitted**, because no such page exists and dead links aren't acceptable.

### 7. Sidebar card: AI Summary
- A white card with `p-5`. The title row reads "AI Summary" (`type-h3`) with an `Info` icon.
- The meta line (11px text-secondary, `mt-1`) reads "Generated {analyzed_at date} · {model}". It replaces "3 min read".
- Body (`mt-4`, 13px/1.6 text-primary): if the stored `summary` contains line breaks, each non-empty line becomes a bullet in a `list-disc pl-4 space-y-4` list, matching the reference. Otherwise the summary renders as one paragraph.
- The footer (11px text-secondary, `mt-5`) reads "AI summaries can make mistakes." The "Provide Feedback" button is omitted because there's no feedback feature.

### 8. Sidebar card: Framing Details (replaces Source Breakdown)
- Source Breakdown needs per-source aggregation, which the schema doesn't have. It's replaced with the section 19 fields the page must still show.
- A white card with `p-5`. The title reads "Framing Details" (`type-h3`) with an `Info` icon.
- A "Framing Notes" subheading (13px/600, `mt-4`), then the notes text (13px/1.6 text-secondary). Line breaks are preserved as separate paragraphs.
- A "Loaded Terms" subheading (13px/600, `mt-5`), then a `flex flex-wrap gap-2` of `Chip showIcon={false} className="h-7 text-[11px]"`. When the list is empty, it shows "None detected" (13px text-secondary).

### Omitted from the reference (not features)
The hamburger menu, "For You / Local / Blindspot", Subscribe, the theme switcher, "Set Location / International Edition", Save / Share / "…", the image caption, "How We Analyze Bias", "Provide Feedback", "View All Sources", the "Stay Informed" newsletter block, and the footer's Company / Help / Connect columns. This is consistent with `home-page-ui.md`.

### Responsiveness
- Below `lg`, there's a single column in the order article → sidebar cards → related stories. The sidebar cards are full width.
- At 360px, the title is 26px, the meta row wraps, "Read original" drops to its own line, related items are 1 column, and there's no horizontal page scroll.
- From `lg` up, the layout has two columns: a fluid main column (`minmax(0,1fr)`) and a 340px sidebar with a 40px gap, inside the 1280px container.

### Pixel expectations
- The hero ratio is 1.9:1 with an 8px radius. The Bias Distribution meter is 28px tall with flush segments.
- Sidebar cards have 20px padding, an 8px radius, a 1px border and 24px between cards.
- The sidebar mini bars are 6px tall with rounded tracks.
- Related thumbnails are 96×72 with a 4px radius, 13px/600 titles clamped to 2 lines, and 11px meta.
- Spacing stays on the 4px scale.

## Decisions / assumptions

1. **Route**: `app/news/[id]/page.tsx`, a Server Component. `params` is awaited (Next 16), and the component is typed with `PageProps<'/news/[id]'>`. `await connection()` keeps dates rendered per request, the same as the home page.
2. **Data seam**: a new server-only `lib/news/article-details.ts` exporting:
   - `type ArticleDetails`: `id`, `title`, `imageUrl`, `publishedAt`, `originalUrl`, `sourceName`, `rawText`, and `analysis: ArticleAnalysisDetails | null`.
   - `type ArticleAnalysisDetails`: `summary`, `sentimentScore`, `sentimentLabel`, `framingLabel`, `leftPercentage`, `centerPercentage`, `rightPercentage`, `confidence`, `framingNotes`, `loadedTerms: string[]`, `disclaimer`, `model` and `analyzedAt`, mirroring the `article_analyses` columns.
   - `type RelatedArticle`: `id`, `title`, `imageUrl`, `sourceName` and `publishedAt`.
   - `getArticleDetails(id, now)` returns `Promise<ArticleDetails | null>`, and `getRelatedArticles(id, now)` returns `Promise<RelatedArticle[]>` (max 5).
   - Both carry `TODO(supabase)` notes. Later they become `getArticleById` and `getRelatedArticles(articleId, embedding)` in `lib/supabase/queries/articles.ts`.
3. **Sample data shares IDs with the home feed**, so every home card link works:
   - Export the 12 home samples from `lib/news/home-feed.ts` via a small `getSampleHomeArticles(now)` helper, or move them to `lib/news/sample-data.ts` and import them from both modules. I'll use the move, because it's cleaner and keeps both seams thin.
   - `sample-1` gets the full reference content: 8 body paragraphs, 5 summary bullet lines, framing notes, loaded terms ("take-it-or-leave-it", "weak agreement", "leadership that was missing"), and 20/31/49 right framing at 0.68 confidence.
   - The other 11 get a short generic body and analysis, clearly marked as sample text, built from their existing framing and sentiment values.
   - `originalUrl` for samples is `https://example.com/sample-article`. Using no real source URLs is consistent with the rule against inventing source URLs.
   - Related articles = the other samples, newest first, limited to 5.
4. **Unknown id** → `notFound()` renders Next's default 404. A custom `not-found.tsx` isn't added.
5. **Missing analysis** (possible later in production): the page still renders the article. The Bias Distribution, Bias Analysis and AI Summary cards show "Analysis pending", and the Framing Details card and Related section are hidden.
6. **Metadata**: `generateMetadata` sets `title: "{article title} | biasly News"` and a `description` taken from the first summary line (or the tagline). `getArticleDetails` is wrapped in React `cache()` so metadata and the page share one lookup.
7. **Header active state**: add an optional `activeNav?: "home"` prop to `SiteHeader`. The home page passes `"home"`, and the details page passes nothing. Only then does Home get `aria-current` and the underline.
8. **New pure helpers in `lib/format.ts`**:
   - `formatMediumDate(iso)` returns "May 31, 2026" (UTC, en-US).
   - `estimateReadMinutes(text)` returns `ceil(words / 230)`, with a minimum of 1.
   - `formatSignedScore(value)` returns "+0.05" / "−0.40".
9. **Components**: a new `components/news/article-details/` folder with small presentational server components:
   - `article-header.tsx`
   - `bias-distribution-card.tsx`
   - `article-body.tsx`
   - `related-stories.tsx`
   - `bias-analysis-card.tsx`
   - `ai-summary-card.tsx`
   - `framing-details-card.tsx`
   - `sidebar-card.tsx`: a shared card shell with the title plus the info icon

   The shared `FRAMING_DISCLAIMER` string moves to `lib/news/framing.ts` along with `framingColorClass(label)`. The two existing cards keep their local copies unchanged, so there's no unrelated refactor.
10. No `"use client"` anywhere, because nothing on the page is interactive beyond links.

## Files likely to change

- `app/news/[id]/page.tsx`: new
- `lib/news/article-details.ts`: new (types and seam)
- `lib/news/sample-data.ts`: new (shared sample records, moved from `home-feed.ts` and extended)
- `lib/news/home-feed.ts`: imports samples from `sample-data.ts`; its behavior doesn't change
- `lib/news/framing.ts`: new (disclaimer constant, label → color class)
- `lib/format.ts`: adds `formatMediumDate`, `estimateReadMinutes` and `formatSignedScore`
- `components/layout/site-header.tsx`: adds the `activeNav` prop
- `app/page.tsx`: passes `activeNav="home"`
- `components/news/article-details/*.tsx`: new (8 small components)

No changes to `globals.css`, `BiasMeter`, `Chip`, `Button`, `Logo`, `NewsCard` or `TopNewsCard`.

## Implementation requirements

- TypeScript with explicit exported prop types and no `any`.
- `page.tsx` only fetches, handles `notFound`, and composes. Formatting logic lives in `lib/format.ts` and `lib/news/framing.ts`.
- Percent display uses `formatPercent`. Labels use `capitalize`.
- Every framing value is labeled **AI-estimated**, as AGENTS.md section 19 requires.
- Accessibility:
  - There's one `h1`, which is the article title. Card titles are `h2`, and related item titles are `h3`.
  - The hero `alt` is the article title. Thumbnails use `alt=""`, because the title is adjacent.
  - The external link has a visually hidden "(opens in a new tab)".
  - Mini bars are `aria-hidden`, because the adjacent percentage text carries the value.
  - Focus-visible styles come from the design system.
- No horizontal page scroll at 360px.

## Security requirements

- UI only: no env vars, secrets, mutations, scraping or AI calls.
- `lib/news/article-details.ts` and `sample-data.ts` start with `import "server-only"`.
- `id` from `params` is treated as untrusted. It's used only as a lookup key, and anything that doesn't match a known record hits `notFound()`. It's never interpolated into HTML or queries.
- `originalUrl` is rendered only when it parses as an `http:` or `https:` URL (this guards against `javascript:` URLs from future scraped data).

## Acceptance criteria

- `/news/sample-1` visually matches the reference layout, with the deviations listed above. It shows:
  - the source eyebrow, title, meta row with the "Read original" link, and hero image
  - the Bias Distribution meter (Left 20% / Center 31% / Right 49%)
  - the full body
  - the Related Stories grid (5 items)
  - the sidebar: Bias Analysis ("Right 49%", L/C/R rows, sentiment, disclaimer), AI Summary (bullets, generated date and model) and Framing Details (notes and loaded-term chips)
- Every home card link opens its details page.
- `/news/does-not-exist` returns the 404 page.
- Home still renders, with "Home" underlined. On the details page, Home isn't marked current.
- The browser tab title is "{title} | biasly News".
- Single-column order on mobile is article → sidebar → related, with no horizontal scroll at 360px.
- `npm run typecheck`, `npm run lint` and `npm run build` pass.

## Checks to run

```
npm run typecheck
npm run lint
npm run build
```

## Manual test steps (after implementation)

1. `npm run dev`
2. Open `http://localhost:3000` and click the first card ("Trump Sends Iran Revised Peace Proposal…"). The URL should be `/news/sample-1`.
3. Compare the page with the reference:
   - The title, the source · date · "N min read" meta row, and "Read original" on the right, which opens a new tab.
   - The hero image, then the Bias Distribution card with the red/gray/blue meter and "AI-estimated · 68% confidence".
   - The body paragraphs, then "Related Stories" in 2 columns with 5 items.
   - The sidebar has three cards:
     - Bias Analysis: "Right 49%" in blue, L/C/R rows with mini bars, the sentiment row and the disclaimer.
     - AI Summary: bullets, "Generated … · model".
     - Framing Details: notes and loaded-term chips.
4. Hover the info icons to see the AI-estimated tooltip. Click a related story and confirm it navigates.
5. Open `http://localhost:3000/news/does-not-exist` and confirm the 404.
6. Resize to 1024px (two columns), 768px and 375px (single column: article, then sidebar cards, then related). Confirm there's no horizontal scroll.
7. Go back to `/` and confirm Home is still underlined and the grid is unchanged. `/design-system` is unchanged.
