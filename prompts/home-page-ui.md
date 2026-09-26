# Home Page UI — biasly News

## Goal

Build the biasly home page (`/`) from the attached reference ("Top News" grid). It has a dark utility bar, a main header, a source chip row, a "Top News" heading over a 3-column grid of stacked news cards, and a dark footer. The page is built from the existing design system (`app/globals.css` tokens, `Logo`, `Button`, `Chip`, `BiasMeter`) with no one-off colors.

This task is UI only. Supabase and Clerk are **not installed yet** (`node_modules/@supabase` and `node_modules/@clerk` are absent, and there is no `lib/supabase/`). The page therefore reads from a typed data seam backed by clearly marked sample data, which the Supabase task will later swap for a real query without changing the UI.

## Skills read

- `AGENTS.md` (sections 5, 19, and 21: UI displays stored data only, card fields, AI-estimated framing)
- `prompts/design-system.md` (tokens, component specs)
- `node_modules/next/dist/docs/01-app/01-getting-started/` — `03-layouts-and-pages`, `05-server-and-client-components`, `12-images`, `14-metadata-and-og-images`
- Project skills (clerk / supabase / oxylabs / ai-sdk) do not apply. Clerk and Supabase wiring are separate tasks.

## Existing code inspected

- `app/page.tsx` — empty `Home` component.
- `app/layout.tsx` — Poppins, metadata "biasly News", `body` flex column.
- `app/globals.css` — biasly tokens, the `type-*` utilities, and `container-page` (1280px, 16/24px gutter).
- `components/news/news-card.tsx` — a horizontal card (image left). The reference home grid uses a **stacked** card (image on top), so this card is not reused for the grid.
- `components/ui/bias-meter.tsx` — `sm` size is 22px; flush segments; labels collapse to the number below 12%.
- `components/ui/chip.tsx`, `components/ui/button.tsx`, `components/brand/logo.tsx` (it has an `inverted` variant for the dark footer).
- `lib/format.ts` — `formatRelativeTime`, `formatPercent`.
- `next.config.ts` — empty; no `images.remotePatterns`.
- `public/placeholder-article.svg` — neutral placeholder image.

## Visual interpretation of the reference

### 1. Utility bar (top)
- Full-width bar in `bg-inverse` (`#1C1C1F`), about 28px tall, with 11px text in white/`bias-center`.
- The left side of the reference shows "Browser Extension" and "Theme: Light / Dark / Auto". **These are omitted**, because the site is light-theme only and has no extension. The left side shows the tagline "Balanced news coverage, powered by AI." instead.
- The right side shows the current date (e.g. "Saturday, September 26, 2026"). "Set Location" and "International Edition" are omitted because they are not features.

### 2. Main header
- White `bg-bg-primary`, 1px bottom border `border`, about 60px tall, inside `container-page`.
- Left: `Logo size="sm"`, then a nav with **Home** only. Home is 13px, weight 500, with a 2px `text-primary` underline bar under the active item flush with the header bottom, like the reference. "For You", "Local" and "Blindspot" are omitted because they are not features.
- The hamburger icon is omitted (there's no menu to open).
- Right: a **Login** button (`variant="secondary"`, matching the white bordered "Login" in the reference) linking to `/sign-in`. That route arrives with the Clerk task and returns a 404 until then. "Subscribe" is omitted (there's no subscriptions feature).

### 3. Source chip row
- White strip under the header with a 1px bottom border and about 44px of vertical space. It holds a horizontally scrollable single row of `Chip`s (no wrap, hidden scrollbar, `overflow-x-auto`).
- The reference shows topics (World Cup, IPL…) with a `+`. Our schema has **no topics**, so the chips list the **source names** present in the feed (unique, in order of first appearance), rendered as static `Chip showIcon={false}`. The row has an accessible label: `aria-label="Sources in this feed"`.
- Chips in the reference are small (about 26px tall, 11px text). Pass a `className="h-7 text-[11px]"` override rather than changing the `Chip` defaults.

### 4. "Top News" section
- Heading "Top News" is `type-h2` (24px/600) with a top margin of about 40px and a bottom margin of about 24px.
- Grid: `grid gap-6`, 1 column below `md`, 2 columns at `md`, 3 columns at `lg`, inside `container-page`.

### 5. Stacked news card (new `TopNewsCard`)
- `article` with a white bg, 1px `border`, `rounded-md` (8px; the reference corners are small), `shadow-sm` rising to `hover:shadow-md`, and `overflow-hidden`. It has a full-card link overlay (same pattern as `NewsCard`: the title `Link` has `after:absolute after:inset-0`).
- Image: full width, `aspect-[16/9]`, `object-cover`, `bg-bg-secondary` while loading. The Info overlay sits top-right (a 20px white icon on a `bg-black/40` circle) with the title/aria-label "Framing is AI-estimated, not objective truth."
- Body: `p-3`, `flex flex-col gap-2`, top to bottom:
  1. **Eyebrow** (11px, `type-caption`): **source name** in weight 600 text-primary, then ` · `, then the relative published time in text-secondary. (The reference shows category · region, which we don't store.)
  2. **Title**: 15px, weight 600, line-height 1.3, text-primary, clamped to 3 lines.
  3. **BiasMeter** `size="sm"`, shown only when all three percentages exist. When they are missing, show an "Analysis pending" caption instead.
  4. **Footer meta** (11px, text-secondary, about 8px above): "AI-estimated: {Framing label}" plus " · {n}% confidence" when present, plus " · {Sentiment} sentiment" when present. This replaces the reference's "12 sources", which we don't store.
- The card keeps equal height within a row (`h-full`, and the footer uses `mt-auto`), so the grid rows align like the reference.

### 6. Footer
- `bg-inverse`, white text, `mt-16`.
- Top block inside `container-page`, `py-8`: `Logo variant="inverted" size="sm"` and a 11px tagline "Balanced news coverage powered by AI." in `bias-center` color.
- The reference's Company / Help / Connect link columns are **omitted**, because none of those pages exist and dead links aren't acceptable.
- Bottom bar: 1px top border `white/10`, `py-3`, 11px "© 2026 biasly News. All rights reserved.", with the year computed at render time.

### Typography / colors / spacing
- Tokens only: `text-primary`, `text-secondary`, `bg-primary`, `surface` (page background, already `body`), `inverse`, `border`, and the bias colors. No raw hex values.
- Spacing stays on the 4px scale.

### Responsiveness
- 360px: 1 column. The utility bar keeps the date only (the tagline is hidden below `sm`), the header shows the logo and Login, and the chip row scrolls horizontally inside itself with no page-level horizontal scroll.
- `md`: 2 columns. `lg`+: 3 columns, max 1280px container.

### Pixel expectations
- The card image aspect is 16:9 and the card radius is 8px, with a 24px grid gap.
- The bias meter is 22px tall and flush, with no gaps between segments.
- The title is 15/600 and clamps to 3 lines. The eyebrow and footer are 11px.
- Known intentional deviation: the reference abbreviates the left label as "L 20%". The existing `BiasMeter` shows "Left 20%" (or just "20%" when narrow). The design-system component stays unchanged.

## Decisions / assumptions

1. **Data seam with sample data.** Add `lib/news/home-feed.ts` exporting:
   - `type HomeArticle` with `id`, `title`, `imageUrl`, `publishedAt`, `sourceName`, `sentimentLabel | null`, `framingLabel | null`, `leftPercentage | null`, `centerPercentage | null`, `rightPercentage | null`, and `confidence | null`. These fields mirror `articles` + `sources` + `article_analyses` (AGENTS.md section 7).
   - `async function getHomeArticles(): Promise<HomeArticle[]>`, which for now returns `SAMPLE_HOME_ARTICLES` (12 items adapted from the reference titles and percentages, with plausible source names like "Reuters", "BBC News", "NPR", "The Guardian", "Fox News", all using `/placeholder-article.svg`). The module gets a `import "server-only"`-style comment and a clear `// TODO(supabase): replace with lib/supabase/queries/articles.ts` note.
   - When Supabase lands, only this function changes: it will select analyzed articles only (`analyzed_at` not null), ordered by `published_at desc`.
   - Are you OK with sample data here? The alternative is installing Supabase and writing the real query now, which widens this task into schema work.
2. **No remote images yet**, so there's no `remotePatterns` change. `TopNewsCard` uses `next/image` with `unoptimized` (same as `NewsCard`), so real article hosts work later without config.
3. **Empty state**: if `getHomeArticles()` returns `[]`, show a centered message under "Top News" in text-secondary: "No analyzed articles yet. Check back soon."
4. **Card link target**: `/news/{id}`. The details page is a separate task, so these links 404 until then.
5. **Layout split**: the header, utility bar and footer go in `components/layout/` and are rendered from `app/page.tsx` for now, not `app/layout.tsx`. That keeps `/design-system` untouched. They can be moved to the root layout when the details page is added.
6. **Server Components only**. No `"use client"`: no interactivity is needed, and the chip row is static.
7. **Date rendering**: the utility-bar date and relative times are computed on the server per request. The page doesn't opt into static caching, so the date stays current (see the docs note on dynamic rendering in Next 16 if the build flags it; if needed, add `await connection()` from `next/server` in the page).

## Files likely to change

- `app/page.tsx` — compose the page and fetch through `getHomeArticles()`
- `components/layout/utility-bar.tsx` — new
- `components/layout/site-header.tsx` — new
- `components/layout/site-footer.tsx` — new
- `components/news/source-chip-row.tsx` — new
- `components/news/top-news-card.tsx` — new (stacked card)
- `lib/news/home-feed.ts` — new (type + sample data seam)
- `lib/format.ts` — add `formatLongDate(date)`, e.g. "Saturday, September 26, 2026" (small and pure)

No changes to `globals.css`, `NewsCard`, `BiasMeter`, `Chip`, `Button` or `Logo`.

## Implementation requirements

- TypeScript with explicit exported prop types and no `any`.
- Components stay small and presentational. `app/page.tsx` only fetches and composes.
- Reuse the `capitalize` + framing disclaimer logic by extracting what's shared from `news-card.tsx` into `lib/format.ts` (the `capitalize` helper) only if it's needed in both. Otherwise keep it local.
- Accessibility: one `h1` on the page (visually hidden "biasly News — Top News", or make "Top News" the `h1` styled `type-h2`; the latter is preferred). The nav uses `aria-current="page"` on Home. Images have `alt=""` because the title is adjacent. Focus-visible styles come from the design system.
- No horizontal page scroll at 360px.

## Security requirements

- UI only: no env vars, no secrets, no data mutation, and no scraping or AI calls from the page.
- `lib/news/home-feed.ts` is server-only (it's imported only by the Server Component page) so the future Supabase service-role query can't leak to the browser.

## Acceptance criteria

- `/` renders the utility bar, header, source chip row, "Top News" heading, a 12-card grid (3/2/1 columns), and the footer, visually matching the reference layout with the deviations listed above.
- Each card shows the image, source, published time, title, the AI-estimated framing meter (L/C/R %), the framing label, confidence, and sentiment (AGENTS.md section 19).
- Framing is always labeled "AI-estimated".
- The empty state renders when there is no data (verify by temporarily returning `[]`).
- `npm run typecheck`, `npm run lint` and `npm run build` pass.

## Checks to run

```
npm run typecheck
npm run lint
npm run build
```

## Manual test steps (after implementation)

1. `npm run dev`
2. Open `http://localhost:3000` and compare it with the reference:
   - The dark utility bar shows today's date on the right.
   - The header has the logo, "Home" with an underline, and the Login button on the right.
   - The chip row lists the source names and scrolls horizontally when narrow.
   - "Top News" shows 12 cards in 3 columns at ≥1024px.
   - Each card has a 16:9 image, an info icon (hover shows the AI-estimated tooltip), the source · time eyebrow, the title, the L/C/R meter, and the footer meta.
3. Resize to 768px (2 columns) and 375px (1 column). Confirm there is no horizontal page scroll.
4. Hover a card and confirm the shadow lifts. Tab through the page and confirm focus rings on Login and on the card titles.
5. `/design-system` still renders unchanged.
