# Design System — biasly News

## Goal

Implement the biasly design system from the attached UI reference as reusable foundations for the app: design tokens (colors, typography, spacing, grid, shadows, radius), the Poppins font, the logo, and the core UI primitives (buttons, chips, bias meter, icons, news card). Later tasks (home page, details page) must be able to build pages from these pieces with no one-off styling.

This task builds the design foundations only. It does not add data fetching, Supabase, Clerk, or page features.

## Skills read

- `AGENTS.md`
- `node_modules/next/dist/docs/01-app/01-getting-started/13-fonts.md` (`next/font/google` in the root layout)
- `node_modules/next/dist/docs/01-app/01-getting-started/11-css.md` (Tailwind v4 via `@import "tailwindcss"` + `@tailwindcss/postcss`)
- No project skill (clerk / supabase / oxylabs / ai-sdk) applies to this UI-only task.

## Existing code inspected

- `package.json` — Next 16.3.6, React 19.2, Tailwind v4, no shadcn, no `lucide-react`, no `typecheck` script.
- `app/globals.css` — default create-next-app tokens (`--background`, `--foreground`), dark-mode media query, Arial body font.
- `app/layout.tsx` — loads Geist / Geist Mono, default metadata "Create Next App".
- `app/page.tsx` — empty `Home` component.
- `tsconfig.json` — `@/*` path alias exists.
- No `components/`, `lib/`, or `components.json` yet.

## Visual interpretation of the reference

### Brand
- Wordmark "biasly": Poppins Bold, tight tracking (~-0.04em), near-black `#0D0D0F`.
- "News" set under the wordmark, right-aligned under the "sly" letters, Poppins Medium, about 38% of the wordmark size, text-secondary `#6B7280`.
- Tagline: "Balanced news coverage, powered by AI." in body-large text-secondary.
- Inverted variant (white wordmark, light-gray "News") for dark surfaces, like the dark footer bar.

### Colors (exact hex)
| Token | Hex | Use |
|---|---|---|
| text-primary | `#0D0D0F` | headings, body, primary button bg |
| text-secondary | `#6B7280` | supporting text, meta |
| surface | `#F6F6F6` | page canvas / panels |
| bias-left | `#B42318` | left segment |
| bias-center | `#E5E7EB` | center segment |
| bias-right | `#1D4ED8` | right segment, text-button hover |
| bg-primary | `#FFFFFF` | cards, inputs |
| bg-secondary | `#F0F0F0` | chips, subtle fills |
| border | `#E5E7EB` | card borders, outline buttons |
| divider | `#E5E7EB` | section rules |

Extra values inferred from the reference: primary-hover `#26262B` (slightly lifted black), disabled bg `#E5E7EB` with text `#9CA3AF`, dark footer bar `#1C1C1F`.

Light theme only; the reference has no dark mode. Remove the existing `prefers-color-scheme: dark` override so the UI never flips to dark.

### Typography — Poppins
| Style | Size | Weight | Line height | Use |
|---|---|---|---|---|
| H1 | 32px | 700 | 1.2 | page / screen title |
| H2 | 24px | 600 | 1.3 | section title |
| H3 | 20px | 600 | 1.3 | card / module title |
| H4 | 16px | 500 | 1.4 | subheading |
| Body Large | 16px | 400 | 1.6 | important content |
| Body Medium | 14px | 400 | 1.6 | body text (default body) |
| Body Small | 13px | 400 | 1.6 | supporting text |
| Caption | 11px | 400 | 1.4 | labels, meta text |

Section headers in the reference ("BRAND", "COLORS") are uppercase, semibold, and 13px. They are a style pattern and do not need their own token.

### Spacing
4px base unit, with a scale of 4 / 8 / 16 / 24 / 32 / 40 / 64. Tailwind v4's default `--spacing: 0.25rem` already gives a 4px base, so `p-1`, `p-2`, `p-4`, `p-6`, `p-8`, `p-10` and `p-16` map straight onto the scale. Keep the default and use only those steps in design system components.

### Grid
The container is 1280px max width, with 12 columns, a 24px gutter, and a 24px outer margin. Mobile keeps the 16px side gutter (see Responsiveness).

### Shadows
- sm: `0 1px 2px rgba(0,0,0,0.05)`
- md: `0 4px 12px rgba(0,0,0,0.08)`
- lg: `0 12px 24px rgba(0,0,0,0.12)`

### Border radius
sm 4px · md 8px · lg 12px · full 9999px.

### Buttons (from the "UI Elements" panel)
- Height 36px (h-9), horizontal padding 24px, radius md (8px), Body Medium 14px, weight 500.
- **Primary**: default bg text-primary / white text; hover bg `#26262B`; disabled bg `#E5E7EB` / text `#9CA3AF`.
- **Secondary**: white bg, 1px border `#E5E7EB`, text-primary; hover bg `#F6F6F6`; disabled like primary.
- **Outline**: transparent bg, 1px border `#E5E7EB`, text-primary; hover bg bg-secondary.
- **Text**: no bg or border; hover text becomes bias-right blue `#1D4ED8`.
- Visible focus ring: 2px, text-primary at 30% opacity, with a 2px offset.

### Chip / Category
Pill-ish chip: bg `#F0F0F0`, radius md, height 32px, padding 12px, Body Small 13px weight 500, text-primary, trailing `+` icon (16px). Hover darkens slightly to `#E5E7EB`. It renders as a `<button>` when interactive and a `<span>` otherwise.

### Bias meter
- A horizontal bar 28px tall with 4px radius (sm) and a clipped container. The three segments are Left (`#B42318`, white text), Center (`#E5E7EB`, text-primary), and Right (`#1D4ED8`, white text).
- Segment label reads like "Left 25%": Caption/Body Small, weight 500, centered.
- Segment width follows its percentage. If the values don't sum to 100, normalize the widths (the reference card shows 25/50/49) and still display the raw numbers.
- A 0% segment is not rendered. When a segment is too narrow for its label (under ~12%), show only the number.
- Optional scale row under the meter showing `0%`, `50%` and `100%` in caption text-secondary (`showScale` prop).
- Two sizes: `md` (28px, design system panel) and `sm` (22px, inside cards).
- Accessible: the wrapper has `role="img"` and an `aria-label` such as "AI-estimated framing: Left 25%, Center 50%, Right 25%".

### Icons
Line style, 2px stroke, rounded caps. Use `lucide-react`, which matches this spec by default. Icons shown: Menu, Search, Bookmark, Clock, Info, Share (upload), ExternalLink, Calendar, ChartNoAxesCombined/BarChart, Tag, User, Bell, SlidersHorizontal, CircleCheck, Ellipsis. Default size 20px, `strokeWidth={2}`, `currentColor`.

### Card example
- White bg, 1px border `#E5E7EB`, radius lg (12px), padding 16px, shadow sm (lifts to shadow-md on hover).
- Desktop: horizontal layout. The image is on the left (~45% width, 4:3, radius md, object-cover) with an Info icon button overlaid in the top-right corner (white 20px icon on a translucent dark circle).
- Right column, top to bottom, with a 12px gap:
  1. Eyebrow line: caption/Body Small 12–13px, weight 500, text-primary, items separated by " • ".
  2. Title: H3 (20px / 600 / 1.3), clamped to 3 lines.
  3. Excerpt: Body Medium, text-secondary, clamped to 2 lines.
  4. Bias meter (`sm`).
  5. Meta row: Body Small text-secondary, with a Clock icon + relative time and a Bookmark icon + secondary meta, separated by a 32px gap.
- Mobile (<640px): stacked, image on top at 16:9.

**Mapping to biasly data (AGENTS.md §19):** our schema has no category, region, or read-time fields. The card is presentational and takes props:
- `title`, `href`, `imageUrl`, `sourceName`, `publishedAt` (ISO string), `summary?`
- `sentimentLabel?` (`positive | neutral | negative`), `framingLabel?` (`left | center | right | mixed | unclear`)
- `leftPercentage?`, `centerPercentage?`, `rightPercentage?`, `confidence?`

Rendering:
- Eyebrow shows `sourceName • <sentiment> sentiment`.
- The bias meter renders only when all three percentages exist.
- The meta row shows Clock + relative published time, and Tag + "AI-estimated: <framing label>" (+ " · 72% confidence" when confidence exists).
- The Info overlay's `title` / `aria-label` says "Framing is AI-estimated, not objective truth."
- When analysis fields are missing, the card still renders title, source, image, and date.

## Decisions / assumptions

1. **shadcn/ui is initialized** (it's in the approved stack), using the `new-york` style, the CSS-variables theme, and `lucide-react` icons. After init, the generated oklch palette in `globals.css` is **replaced** with the biasly tokens above, mapped onto shadcn's variable names (`--background`, `--foreground`, `--primary`, `--secondary`, `--muted`, `--muted-foreground`, `--accent`, `--border`, `--input`, `--ring`, `--card`, `--popover`, `--destructive`, `--radius: 0.5rem`). This way any shadcn component added later inherits the design automatically.
2. Only the shadcn `button` component is added now, restyled to the four variants above. Chip, BiasMeter, Logo and NewsCard are small custom components; there's no shadcn equivalent worth pulling in.
3. Tailwind v4 `@theme` holds the brand tokens: `--color-text-primary`, `--color-text-secondary`, `--color-surface`, `--color-bias-left`, `--color-bias-center`, `--color-bias-right`, `--color-bg-secondary`, `--color-divider`, `--shadow-sm/md/lg`, `--radius-sm/md/lg`, `--container-page: 80rem`. Typography utilities are defined with `@utility` (`text-h1`, `text-h2`, `text-h3`, `text-h4`, `text-body-lg`, `text-body`, `text-body-sm`, `text-caption`), each setting size, weight and line-height together.
4. Poppins is loaded via `next/font/google` with weights 400/500/600/700 and `variable: "--font-poppins"`, and is used as `--font-sans`. Geist and Geist Mono are removed.
5. Light theme only (see Colors).
6. A **`/design-system` preview route** mirrors the reference panels (brand, colors, typography, buttons, chips, bias meter, icons, card example, spacing, grid, shadows, radius, dark footer bar). It's a static page used to verify pixel fidelity and serves as living documentation. It shows sample static props, reads no data, and is marked `robots: noindex`. If you'd rather not ship it, say so and I'll leave it out.
7. `app/page.tsx` is left as-is (the home page is a separate task), except for picking up the new fonts and tokens globally.
8. Add `"typecheck": "tsc --noEmit"` to `package.json`, since AGENTS.md §22 references it and it's missing.
9. Update `metadata` in `app/layout.tsx` to title "biasly News" and description "Balanced news coverage, powered by AI."

## Files likely to change

- `package.json` / `package-lock.json` — shadcn deps (`class-variance-authority`, `clsx`, `tailwind-merge`, `lucide-react`, `tw-animate-css` if init adds it), plus the `typecheck` script
- `components.json` — created by shadcn init
- `app/globals.css` — biasly tokens, shadcn variable mapping, `@theme`, typography `@utility`s, base styles
- `app/layout.tsx` — Poppins font, metadata, body classes (`bg-surface text-text-primary font-sans`)
- `lib/utils.ts` — `cn()` helper (from shadcn)
- `components/ui/button.tsx` — shadcn button restyled (variants: `primary`, `secondary`, `outline`, `text`; sizes `sm`, `md`, `icon`)
- `components/ui/chip.tsx` — new
- `components/ui/bias-meter.tsx` — new
- `components/brand/logo.tsx` — new (`variant: "default" | "inverted"`, `size: "sm" | "md" | "lg"`)
- `components/news/news-card.tsx` — new, presentational
- `lib/format.ts` — `formatRelativeTime(iso)` and `formatPercent(n)`, small and pure
- `app/design-system/page.tsx` — new preview route (decision 6)

## Implementation requirements

- TypeScript, no `any`, and explicit prop types exported from each component.
- All design system components are **Server Components** (no `"use client"`). Hover and focus states are pure CSS. `Button` forwards native button props and supports `asChild` (shadcn Slot) so it can wrap `next/link`.
- Use tokens only, with no raw hex values in components; every color comes from a CSS variable or a Tailwind token.
- `NewsCard` uses `next/image`. Remote article images come from arbitrary hosts, so use `unoptimized` on the card image for now rather than widening `images.remotePatterns` to `**`. Revisit this in the home page task. The `/design-system` sample card uses a local placeholder in `public/` (a neutral gray SVG), with no remote images.
- `BiasMeter` clamps inputs to 0–100 and normalizes widths when the sum is not 100 (a sum of 0 renders an "Unclear" neutral bar).
- `formatRelativeTime` returns output like "2h ago", "3d ago", or "Just now". It's deterministic given a `now` param (default `Date.now()`). The preview page passes a fixed date to avoid hydration mismatch; cards are server-rendered anyway.
- Layout container utility: `mx-auto w-full max-w-page px-4 sm:px-6` (16px mobile gutter, 24px margin from `sm` up).
- Keep the components small; no unrelated refactors.

## Responsiveness

- No horizontal scroll at 360px width.
- The preview page grid is 1 column on mobile, 2 at `md`, and matches the reference's 3-column panel layout at `lg`.
- `NewsCard` is stacked below `sm` and horizontal from `sm` up.
- Bias meter labels collapse to numbers only when segments are narrow.

## Pixel expectations

- Font sizes, weights and line heights match the typography table exactly.
- Colors match the hex table exactly.
- Button height is 36px and the radius is 8px. The card radius is 12px, the card border is 1px `#E5E7EB`, and the chip radius is 8px.
- The bias meter segments are flush with no gaps, and the outer corners are rounded at 4px.

## Security requirements

- UI only: no secrets, no env vars, no data fetching, and no scraping or AI calls.
- The `/design-system` page is static with hardcoded sample props only, and is marked `robots: { index: false }`.

## Acceptance criteria

- Poppins renders site-wide, and Geist is gone.
- `globals.css` exposes the biasly tokens both as Tailwind utilities (`bg-bias-left`, `text-text-secondary`, `shadow-md`, `rounded-lg`, `text-h1`…) and as shadcn variables.
- `Button`, `Chip`, `BiasMeter`, `Logo` and `NewsCard` exist, are typed, and match the reference.
- `/design-system` visually mirrors the reference sheet.
- `npm run typecheck`, `npm run lint` and `npm run build` pass.

## Checks to run

```
npm run typecheck
npm run lint
npm run build
```

## Manual test steps (after implementation)

1. `npm run dev`
2. Open `http://localhost:3000/design-system` and compare it side by side with the reference image:
   - Brand block: wordmark, "News", tagline.
   - Colors: 10 swatches with the correct hex labels.
   - Typography: H1–Caption at the listed sizes (check in DevTools → Computed).
   - Buttons: hover each Primary, Secondary and Text button, then Tab through them to see focus rings. Disabled buttons don't react.
   - Bias meter: Left 25 / Center 50 / Right 25 with the 0/50/100 scale.
   - Card example: resize to 375px wide and confirm it stacks with no horizontal scroll.
3. Open `http://localhost:3000` and confirm the body font is Poppins on a `#F6F6F6` background.
