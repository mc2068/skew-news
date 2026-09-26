# Supabase Database and Data Access — biasly News

## Goal

Add Supabase as the source of truth for biasly (AGENTS.md section 7):

1. A complete SQL schema in `supabase/schema.sql` for the six core tables: `sources`, `articles`, `article_analyses`, `logs`, `oxylabs_schedules` and `oxylabs_schedule_runs`. The user runs it once in Supabase Dashboard → SQL Editor.
2. Hand-written TypeScript database types in `lib/supabase/types.ts`, in the `Database` shape that supabase-js expects.
3. A server-only service-role client and small, typed query modules under `lib/supabase/queries/`. Later tasks (scraping, scheduler, AI analysis, logs) will call these modules.
4. Home page and details page read from Supabase instead of sample data. The UI components and their props stay unchanged. Only the data seams in `lib/news/` change.

Out of scope: pgvector, the `embedding` column and real related-article similarity (section 20); API routes; scraping; analysis; scheduler logic; seed source URLs.

## Skills read

- `AGENTS.md`: sections 5, 7, 9 (URL existence check: at most 15 URLs per `.in()`), 10 (append-only, dedupe on original and canonical URL), 18 (64-bit Oxylabs IDs must never become JS numbers), 19 (pending-analysis check must LEFT JOIN, never rely on `analyzed_at` alone; the `bias_score` formula), 20 (the embedding is added later, not now), and 21 (service role is server-only; the joined-table `.eq()` gotcha).
- `.agents/skills/supabase/SKILL.md`: enable RLS on every table in an exposed schema; never expose the service role key; views and `SECURITY DEFINER` functions bypass RLS (prefer `SECURITY INVOKER`); pin package versions; use the SQL Editor when there is no CLI.
- Supabase changelog (fetched as the skill requires):
  - **Breaking change 2026-04-28: tables are no longer exposed to the Data API automatically** (new projects from 2026-05-30, all projects from 2026-10-30). The schema must `GRANT` privileges explicitly, or supabase-js gets `permission denied` even with the service role.
  - Removal of OpenAPI access for the anon key. This doesn't affect us, because we use the service role.
- `node_modules/next/dist/docs/`: no new Next.js APIs. The existing pages keep `connection()` and `PageProps`.

## Existing code inspected

- `package.json`: no `@supabase/*` packages. Latest `@supabase/supabase-js` is **2.117.2**.
- No `supabase/` directory, no Supabase CLI on PATH, and no `lib/supabase/`.
- `.env.local` already declares `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` (values not inspected). `.env.example` already lists them.
- `lib/news/home-feed.ts`: `getHomeArticles(now)` returns `HomeArticle[]` from `SAMPLE_ARTICLES`, with a `TODO(supabase)`.
- `lib/news/article-details.ts`: `getArticleDetails(id)` (wrapped in React `cache`) and `getRelatedArticles(id)` return sample data, with `TODO(supabase)`. It exports the `ArticleDetails`, `ArticleAnalysisDetails` and `RelatedArticle` types, which the components in `components/news/article-details/*` import.
- `lib/news/sample-data.ts`: only imported by the two seams above.
- `components/news/news-card.tsx`: `SentimentLabel = "positive" | "neutral" | "negative"` and `FramingLabel = "left" | "center" | "right" | "mixed" | "unclear"`.
- `components/news/article-details/related-stories.tsx`: renders nothing when given `[]`.
- `app/news/[id]/page.tsx`: calls `notFound()` when `getArticleDetails` returns null, and only fetches related articles when `analysis` is present.

## Decisions / assumptions

1. **Access model: service role on the server only.** Clerk handles auth, not Supabase Auth, so no Supabase JWT carries a user. All reads and writes go through a `server-only` service-role client. The anon key is **not used** by app code; the env var stays declared for completeness.
2. **RLS enabled on every table, with no policies.** Grants go to `service_role` only. We revoke all from `anon` and `authenticated`, so the public anon key can read nothing through the Data API. `service_role` bypasses RLS.
3. **`bias_score` is a generated column**: `generated always as ((right_percentage - left_percentage)::numeric / 100) stored`. It can never disagree with the percentages, and inserts never send it.
4. **Framing percentages are `smallint` 0–100**, with a table `check` that they sum to 100. The AI task will round to integers that sum to 100 before saving.
5. **Dedupe:** `articles.original_url` is `unique not null`. `canonical_url` is nullable, with a partial unique index `where canonical_url is not null`. `insertArticle` maps Postgres `23505` to a `{ status: "duplicate" }` result instead of throwing, so the pipeline can count duplicates.
6. **`image_url` and `published_at` are `not null`** at the DB level, as a backstop for the article content gate.
7. **Pending-analysis check is a SQL function** `public.get_pending_analysis_articles(p_limit int)`. It does a real `LEFT JOIN article_analyses … WHERE aa.id IS NULL`, ordered by `scraped_at`. It is `SECURITY INVOKER`, `set search_path = ''`, and execute is revoked from `public`/`anon`/`authenticated` and granted to `service_role`. This matches section 19 exactly and avoids PostgREST embedded-filter gotchas. Section 20 will later extend it with `or aa.embedding is null`.
8. **Oxylabs IDs are stored as `text`** (`oxylabs_schedule_id`, `oxylabs_run_id`, `oxylabs_job_id`), never `bigint`, so they never pass through a JS number.
9. **Scheduler tables get a minimal, reasonable shape now.** The scheduler task consults the live Oxylabs docs and may `ALTER` them. Data-access functions for those two tables are **deferred to the scheduler task**, but their types are included.
10. **The details page shows only analyzed articles** (`analyzed_at is not null`), consistent with the home page. Unknown, unanalyzed or malformed IDs (not a UUID) return `null` and the page shows a 404, without a DB error.
11. **Related articles return `[]` until section 20.** The UI already hides the section on an empty list. The seam keeps its signature and a `TODO(pgvector)`.
12. **`sample-data.ts` is deleted.** Sample IDs like `/news/sample-1` will 404. The home page shows its existing "No analyzed articles yet" empty state until real data exists.
13. **No seed sources.** AGENTS.md forbids inventing source URLs. The test steps give an `INSERT` template for the user to fill in with their own homepage URLs.
14. **Home feed limit:** 60 newest analyzed articles, set by a centralized `HOME_FEED_LIMIT` constant.
15. **Timestamps are `timestamptz`, IDs are `uuid default gen_random_uuid()`.** There are no `updated_at` triggers. The code sets `updated_at` explicitly on the two tables that are updated (`sources`, `oxylabs_schedules`).

## Files likely to change

- `package.json` / `package-lock.json`: add `@supabase/supabase-js` pinned to `2.117.2` (exact version, no caret).
- **new** `supabase/schema.sql`
- **new** `lib/supabase/env.ts`: reads and validates the Supabase env vars and throws a clear error naming the missing variable.
- **new** `lib/supabase/server.ts`: `createServiceRoleClient()`
- **new** `lib/supabase/types.ts`
- **new** `lib/supabase/errors.ts`: `isUniqueViolation(error)` and `SupabaseQueryError`
- **new** `lib/supabase/queries/sources.ts`
- **new** `lib/supabase/queries/articles.ts`
- **new** `lib/supabase/queries/analyses.ts`
- **new** `lib/supabase/queries/logs.ts`
- `lib/news/home-feed.ts`, `lib/news/article-details.ts`: swap sample data for queries, keeping the exported types and signatures (`getHomeArticles` keeps an optional unused-safe signature; the `now` param is removed if nothing needs it).
- `app/page.tsx`, `app/news/[id]/page.tsx`: only if the seam signature changes (for example, dropping `now` from `getHomeArticles`), and to fix the "sample timestamps" comment.
- **delete** `lib/news/sample-data.ts`

## Implementation requirements

### `supabase/schema.sql`

The file must be idempotent where practical (`create table if not exists`, `create index if not exists`, `create or replace function`) and must contain, in order:

- `create extension if not exists pgcrypto;` (for `gen_random_uuid`, usually already present)
- **sources**: `id uuid pk`, `name text not null unique`, `listing_url text not null unique`, `parser_strategy text null`, `is_active boolean not null default true`, `logo_url text null`, `created_at timestamptz not null default now()`, `updated_at timestamptz not null default now()`
- **articles**: `id uuid pk`, `source_id uuid not null references sources(id) on delete restrict`, `original_url text not null unique`, `canonical_url text null`, `title text not null`, `image_url text not null`, `published_at timestamptz not null`, `raw_text text not null`, `scraped_at timestamptz not null default now()`, `analyzed_at timestamptz null`
  - partial unique index on `canonical_url where canonical_url is not null`
  - index on `source_id`
  - partial index `(published_at desc) where analyzed_at is not null` for the home feed
- **article_analyses**: `id uuid pk`, `article_id uuid not null unique references articles(id) on delete cascade`, `summary text not null`, `sentiment_score numeric(4,3) not null check between -1 and 1`, `sentiment_label text not null check in ('positive','neutral','negative')`, `bias_label text not null check in ('left','center','right','mixed','unclear')`, `left_percentage smallint not null check 0..100`, the same for `center_percentage` and `right_percentage`, a table check that the three sum to 100, the generated `bias_score numeric(4,3)`, `confidence numeric(4,3) not null check between 0 and 1`, `framing_notes text not null`, `loaded_terms text[] not null default '{}'`, `disclaimer text not null`, `model text not null`, `created_at timestamptz not null default now()`
- **logs**: `id uuid pk`, `level text not null check in ('info','warn','error')`, `scope text not null` (for example `scrape`, `analyze`, `scheduler`, `cron`), `message text not null`, `metadata jsonb not null default '{}'`, `created_at timestamptz not null default now()`, plus an index `(created_at desc)`
- **oxylabs_schedules**: `id uuid pk`, `source_id uuid not null unique references sources(id) on delete cascade`, `oxylabs_schedule_id text not null unique`, `cron_expression text not null`, `is_active boolean not null default true`, `next_run_at timestamptz null`, `created_at`, `updated_at`
- **oxylabs_schedule_runs**: `id uuid pk`, `schedule_id uuid not null references oxylabs_schedules(id) on delete cascade`, `oxylabs_run_id text not null`, `oxylabs_job_id text not null unique`, `result_status text not null`, `processed_at timestamptz null`, `created_at`, plus an index on `schedule_id`
- **function** `public.get_pending_analysis_articles(p_limit integer default 50)`: `returns setof public.articles`, `language sql`, `stable`, `security invoker`, `set search_path = ''`. Body: `select a.* from public.articles a left join public.article_analyses aa on aa.article_id = a.id where aa.id is null order by a.scraped_at asc limit p_limit;`
- **Security block:**
  - `alter table … enable row level security;` on all six tables
  - `revoke all on <table> from anon, authenticated;`
  - `grant select, insert, update, delete on <table> to service_role;`
  - `revoke execute on function … from public, anon, authenticated; grant execute … to service_role;`
- A header comment explaining that the file is run in the SQL Editor, that pgvector is added in section 20, and that this file must stay in sync with `lib/supabase/types.ts`.

### `lib/supabase/types.ts`

- A `Database` type with `public.Tables.<name>.{Row, Insert, Update, Relationships}` for all six tables, `Functions.get_pending_analysis_articles`, `Views: {}`, `Enums: {}` and `CompositeTypes: {}`, matching what `supabase gen types` would output. `Relationships` entries are needed for the typed joins `articles → sources` and `article_analyses → articles` (mark one-to-one with `isOneToOne: true`).
- `bias_score` appears in `Row` but not in `Insert`/`Update`.
- Exported unions `SentimentLabel`, `FramingLabel` (identical to the ones in `news-card.tsx`) and `LogLevel`, and convenience aliases `SourceRow`, `ArticleRow`, `ArticleInsert`, `ArticleAnalysisRow`, `ArticleAnalysisInsert`, `LogInsert` and so on.
- Numeric columns are typed as `number`. We store integers and small decimals, and PostgREST returns `numeric` as a JSON number.

### `lib/supabase/env.ts` and `server.ts`

- Both start with `import "server-only"`.
- `createServiceRoleClient()` returns `createClient<Database>(url, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } })`. It is created lazily on first call and memoized at module scope.
- A missing env var throws `Error("Missing SUPABASE_SERVICE_ROLE_KEY …")` with the variable name, never its value.

### Query modules (all `server-only`, small typed functions, no `any`)

Every function checks `error` and throws `SupabaseQueryError(context, error)`, except where a typed result is specified below.

**`queries/sources.ts`**
- `getActiveSources(): Promise<SourceRow[]>`: `is_active = true`, ordered by `name`.
- `getActiveSourcesByNames(names: string[]): Promise<SourceRow[]>`: for "scrape these sources" (section 8).

**`queries/articles.ts`**
- `HOME_FEED_LIMIT = 60`, `URL_CHECK_CHUNK_SIZE = 15`.
- `getHomeFeedArticles(limit = HOME_FEED_LIMIT)`: selects from `articles` with `sources(name, logo_url)` and `article_analyses!inner(sentiment_label, bias_label, left_percentage, center_percentage, right_percentage, confidence)`, `.not("analyzed_at", "is", null)`, ordered by `published_at` desc, with the limit. It uses no `.eq()` on a joined table.
- `getArticleById(id: string)`: returns `null` right away if `id` isn't a UUID (regex). Otherwise it selects the article with `sources(name)` and `article_analyses(*)`, filtered by `analyzed_at not null`, with `.maybeSingle()`.
- `getExistingArticleUrls(urls: string[]): Promise<Set<string>>`: the **URL existence check**. It dedupes the input and queries in chunks of at most 15 using `.in("original_url", chunk)` and then `.in("canonical_url", chunk)`. It returns the set of input URLs that already exist in either column.
- `insertArticle(article: ArticleInsert): Promise<{ status: "inserted"; id: string } | { status: "duplicate" }>`: a plain insert (append-only; no upsert, no delete). `23505` returns `duplicate`.
- `getPendingAnalysisArticles(limit: number): Promise<ArticleRow[]>`: calls `.rpc("get_pending_analysis_articles", { p_limit: limit })`.
- `markArticleAnalyzed(id: string)`: sets `analyzed_at = now()`.
- `getRelatedArticles`: **not added yet** (section 20). A comment notes where it will go.

**`queries/analyses.ts`**
- `insertArticleAnalysis(analysis: ArticleAnalysisInsert): Promise<{ status: "inserted"; id: string } | { status: "duplicate" }>`

**`queries/logs.ts`**
- `writeLog(entry: LogInsert): Promise<void>`: **never throws**. On failure it `console.error`s and returns, because logging must not break a pipeline run.
- `getRecentLogs(limit = 100)`: newest first.

### Data seams in `lib/news/`

- `home-feed.ts`: `getHomeArticles()` maps `getHomeFeedArticles()` rows to the existing `HomeArticle` type. `article_analyses` may come back as an object or a single-element array depending on relationship inference, so a small `firstOrSelf` helper normalizes it. Rows missing a source or an analysis are dropped defensively.
- `article-details.ts`: `getArticleDetails` stays wrapped in `cache`, calls `getArticleById`, and maps to `ArticleDetails`/`ArticleAnalysisDetails`. `analyzedAt` comes from `articles.analyzed_at`, `framingLabel` from `bias_label`, `model` from `model`. `getRelatedArticles(id)` returns `[]` with `TODO(pgvector): section 20`. Exported types are unchanged.
- Delete `sample-data.ts` and remove all its imports.

## Security requirements

- The service role key is only read in `lib/supabase/env.ts`, which is `server-only`. There are no `NEXT_PUBLIC_` additions. No client component imports anything from `lib/supabase/`.
- RLS is on for all six tables. `anon`/`authenticated` have no table privileges and can't execute the RPC.
- The RPC is `SECURITY INVOKER` with an empty `search_path`, never `SECURITY DEFINER`.
- Invalid article IDs are rejected before querying (no raw user input interpolated into filters; supabase-js parameterizes anyway).
- Error messages and logs never include key values.
- The package version is pinned exactly and the lockfile is updated.

## Acceptance criteria

- `supabase/schema.sql` runs cleanly on a fresh Supabase project in the SQL Editor, and re-running it doesn't error.
- In the SQL Editor, inserting an analysis whose percentages don't sum to 100 fails the check. `bias_score` is computed automatically.
- With an empty DB, `/` renders the "No analyzed articles yet" state without errors.
- After inserting one source, one article and one analysis, and setting `analyzed_at` (manual steps below), `/` shows the card and `/news/<uuid>` shows the full analysis. `/news/not-a-uuid` and `/news/sample-1` return 404.
- Querying the tables with the anon key over REST returns a permission error or an empty result, never rows.
- `lib/news/sample-data.ts` is gone, and nothing references `SAMPLE_`.
- `npm run typecheck`, `npm run lint` and `npm run build` pass.

## Checks to run

- `npm run typecheck`
- `npm run lint`
- `npm run build` (new server modules and a changed page data source)

## Manual test steps (after implementation)

1. **Run the schema:** Supabase Dashboard → SQL Editor → paste all of `supabase/schema.sql` → Run. Confirm that Table Editor shows the six tables with RLS enabled.
2. **Fill in `.env.local`** with `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` (Project Settings → API). Restart `npm run dev`.
3. Open `http://localhost:3000`. It should show the empty state. `/news/sample-1` should return 404.
4. **Add a source**, using your own real homepage URL:
   ```sql
   insert into public.sources (name, listing_url) values ('<Source name>', '<https://homepage-url>') returning id;
   ```
5. **Add a test article and analysis** (a manual stand-in until scraping and AI analysis exist):
   ```sql
   with a as (
     insert into public.articles (source_id, original_url, title, image_url, published_at, raw_text)
     values ('<source id>', 'https://example.com/test-article-1', 'Test article', 'https://picsum.photos/800/420', now(), 'Paragraph one.' || chr(10) || chr(10) || 'Paragraph two.')
     returning id
   )
   insert into public.article_analyses (article_id, summary, sentiment_score, sentiment_label, bias_label, left_percentage, center_percentage, right_percentage, confidence, framing_notes, loaded_terms, disclaimer, model)
   select id, 'Test summary.', 0.1, 'neutral', 'center', 20, 60, 20, 0.7, 'Test notes.', array['term'], 'Framing is AI-estimated, not objective truth.', 'manual-test' from a
   returning article_id, bias_score;
   ```
   Then run `update public.articles set analyzed_at = now() where id = '<article_id>';`
6. Reload `/`. The card should appear. Open it, and the details page should show the summary, 20/60/20 framing, 70% confidence, notes, the loaded term and the disclaimer. Related Stories should be hidden.
7. **Check the pending detection:** run `select id from public.get_pending_analysis_articles(10);`. The test article shouldn't be listed. Then run `delete from public.article_analyses where article_id = '<id>';` and run the select again. It should now be listed even though `analyzed_at` is still set (section 19).
8. **Check the constraints:** inserting an analysis with percentages 50/50/50 should fail with a check violation. Inserting the same `original_url` twice should fail with a unique violation.
9. **Check the anon lockdown:**
   `curl "$NEXT_PUBLIC_SUPABASE_URL/rest/v1/articles?select=id" -H "apikey: $NEXT_PUBLIC_SUPABASE_ANON_KEY"` should return a `permission denied` error (42501), not rows.
10. Clean up the test rows if you like: `delete from public.articles where original_url like 'https://example.com/test-article-%';` (the analysis cascades).
