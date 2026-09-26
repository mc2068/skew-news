# pgvector Embeddings and Related Articles — biasly News

## Goal

Implement AGENTS.md section 20:

1. Enable pgvector and add `article_analyses.embedding vector(1536)` with an IVFFlat cosine index.
2. Extend `POST /api/analyze` (`runAnalysis`) so every analysis also produces a Gemini `gemini-embedding-001` embedding (`outputDimensionality: 1536`), saved to `article_analyses.embedding`. `analyzed_at` is stamped only after both the analysis and the embedding are saved.
3. Backfill: articles whose `article_analyses` row exists but has `embedding IS NULL` are picked up by the pending check, and only the embedding is generated for them. The analysis is not re-run.
4. Add `getRelatedArticles(articleId, embedding)` in `lib/supabase/queries/articles.ts` and show up to 5 related articles on the news details page, ordered by cosine distance. The section is hidden when the current article has no embedding.

Out of scope: the cron route, Oxylabs Scheduler, home page changes, re-analysis of existing analyses, and new env variables.

## Skills read

- `AGENTS.md` sections 7, 14, 15, 19, 20, 21 and the joined-table filter gotcha.
- `.agents/skills/supabase/SKILL.md`: RLS on every exposed table; explicit grants; functions `security invoker` with execute revoked from `public`/`anon`/`authenticated`; verify changes with a test query.
  - Live docs (`/docs/guides/database/extensions/pgvector.md`): enable with `create extension vector with schema extensions;`.
  - Live docs (`/docs/guides/ai/vector-indexes/ivf-indexes.md`): "build IVFFlat indexes only after the table has sufficient data". `ivfflat.probes` trades speed for recall.
- `.agents/skills/ai-sdk/SKILL.md`: verified against the installed packages (`ai@7.0.116`, `@ai-sdk/google@4.0.82`):
  - `embed({ model, value, providerOptions, maxRetries, abortSignal })` returns `{ embedding: number[] }`.
  - `provider.embeddingModel(modelId)` (`embedding`/`textEmbedding` are aliases; `textEmbeddingModel` is deprecated).
  - `GoogleEmbeddingModelOptions` (exported type) has `outputDimensionality` and `taskType` (includes `"SEMANTIC_SIMILARITY"`). They are passed as `providerOptions: { google: { ... } satisfies GoogleEmbeddingModelOptions }`.

## Existing code inspected

- `supabase/schema.sql`: the `article_analyses` table has no embedding column. `get_pending_analysis_articles(p_limit)` returns `setof public.articles` where `aa.id is null`. It is `security invoker`, `search_path = ''`, and service_role only.
- `lib/supabase/types.ts`: hand-written `Database` type; `Functions.get_pending_analysis_articles` returns `ArticleRow[]`.
- `lib/supabase/queries/articles.ts`: `getArticleById` selects `article_analyses ( * )`; `getPendingAnalysisArticles`, `getArticlesAnalysisStateByIds` (JS-side LEFT JOIN for selected IDs), `markArticleAnalyzed`; a placeholder comment for `getRelatedArticles`.
- `lib/supabase/queries/analyses.ts`: `insertArticleAnalysis`.
- `lib/ai/gemini.ts` (`getGoogleProvider`, `getAnalysisModel`), `lib/ai/limits.ts`, `lib/ai/rate-limiter.ts`, `lib/ai/analyze-article.ts` (limiter + `stopReason`, `maxRetries: 0`, 429 → `quota_exceeded`).
- `lib/pipeline/analysis-pipeline.ts`: batches, `attemptedIds`, `selectedIdsSource`, `processArticle`, `saveAnalysis`, summary + `writeLog`.
- `lib/news/article-details.ts`: `getRelatedArticles(id)` is a stub returning `[]` (TODO pgvector); `RelatedArticle` type = `{ id, title, imageUrl, sourceName, publishedAt }`.
- `app/news/[id]/page.tsx`: already renders `<RelatedStories articles={related} />` under the article; `components/news/article-details/related-stories.tsx` renders nothing for an empty list. **The UI already exists and stays as designed** (heading "Related Stories", 2-column list with thumbnails).

## Decisions / assumptions

1. **Extension schema**: `create extension if not exists vector with schema extensions;` (Supabase default, and the same as enabling it in Dashboard → Database → Extensions). Column type `extensions.vector(1536)`.
2. **Schema delivery**: `supabase/schema.sql` stays the single re-runnable file. A new "pgvector (section 20)" block uses `alter table … add column if not exists`, `create index if not exists`, and `drop function if exists` + `create function` for the changed RPC. Re-running the whole file in SQL Editor applies the upgrade to the existing database.
3. **IVFFlat on a small table**: the docs warn that IVFFlat built on little data has poor clusters, and a low `probes` value can then return fewer than 5 rows. Use `with (lists = 10)`, and set `ivfflat.probes = 10` on the related-articles function (function-level `SET` clause). Probes equal to lists makes the scan exhaustive: correct results now, and the index shape AGENTS.md requires. A comment notes to raise `lists` (≈ rows/1000) and rebuild with `reindex index` once the table holds thousands of analyses.
4. **Pending check extended (section 19 + 20)**: `get_pending_analysis_articles` becomes `(p_limit integer default 50, p_article_ids uuid[] default null)`. It returns every `articles` column plus `needs_analysis boolean`, where:
   - pending = `aa.id is null or aa.embedding is null`
   - `needs_analysis = aa.id is null`
   - when `p_article_ids` is non-null, only those IDs are considered.

   The return type changes, so the file runs `drop function if exists public.get_pending_analysis_articles(integer);` first. The two-argument signature gets its own revoke/grant.
5. **Selected-IDs mode**: `getArticlesAnalysisStateByIds` is replaced by two calls. The RPC with `p_article_ids` gives the pending rows. A light `select id … in(ids)` query (new `getExistingArticleIds`) gives the known IDs. `already_analyzed` = known − pending, `not_found` = requested − known. This avoids selecting 1536-float embeddings just to check for null.
6. **Per-article flow** in `processArticle`:
   - `needs_analysis = true`: analyze (as today) → embed → insert the analysis **with** the embedding → `markArticleAnalyzed`.
     - If embedding fails after a valid analysis: save the analysis with `embedding = null`, do **not** stamp `analyzed_at`, and count the article as failed `embedding_<reason>`. The next run backfills the embedding without repeating the analysis call.
   - `needs_analysis = false` (backfill): embed → `updateAnalysisEmbedding(articleId, embedding)` → stamp `analyzed_at` only if it is currently null (keeps the original analysis time). Outcome kind `backfilled`.
7. **Embedding input**: `"${title}\n\n${raw_text}"` trimmed and cut to `MAX_EMBEDDING_INPUT_CHARS = 8_000`, which stays inside the model's 2,048-token input. `taskType: "SEMANTIC_SIMILARITY"`, `outputDimensionality: 1536`, `maxRetries: 0`, `abortSignal: AbortSignal.timeout(EMBEDDING_CALL_TIMEOUT_MS = 30_000)`.
8. **Embedding validation**: before saving, the result must have exactly 1536 finite numbers; otherwise the article fails as `embedding_invalid`. Stored as the pgvector text literal `JSON.stringify(embedding)` (`"[0.1,…]"`), which matches the `string` type that `supabase gen types` emits for vector columns.
9. **Rate limiting**: the embedding model has its own quota. The run gets a second limiter, `createRateLimiter(EMBEDDING_REQUESTS_PER_MINUTE)`, with the constant `EMBEDDING_REQUESTS_PER_MINUTE = 60` in `lib/ai/limits.ts` (no new env var). Any 429 (analysis or embedding) sets the existing run-level `quotaExceeded` flag and stops further model calls. The warning names which model hit the limit.
10. **Related articles query**: supabase-js cannot order by `<=>`, so this uses a SQL function `match_related_articles(p_article_id uuid, p_query_embedding extensions.vector(1536), p_match_count integer default 5)`. It returns `id, title, image_url, published_at, source_name, similarity`, and:
    - joins `article_analyses` → `articles` → `sources`
    - filters `aa.embedding is not null and a.analyzed_at is not null and a.id <> p_article_id`
    - orders by `aa.embedding operator(extensions.<=>) p_query_embedding` and limits to `least(p_match_count, 20)`
    - is `stable`, `security invoker`, `search_path = ''` (hence the schema-qualified operator), with `set ivfflat.probes = 10`, service_role only

    `getRelatedArticles(articleId, embedding)` in `lib/supabase/queries/articles.ts` calls it through the service-role client.
11. **Details page data**: `ARTICLE_DETAILS_SELECT` already returns `article_analyses(*)`, so `embedding` comes back as a string. `ArticleDetails` gains `embedding: string | null`, which is server-only: the page passes it to `getRelatedArticles` and never to a client component. `lib/news/article-details.ts#getRelatedArticles(article)` maps rows to `RelatedArticle` and returns `[]` when `embedding` is null. The page calls it only when `analysis && article.embedding`.
12. **Summary shape**: `AnalysisRunSummary` gains `embeddingModel`, `articlesBackfilled`, and `BatchResult.backfilled`. The status rules are unchanged; a run with only backfills and no failures is `completed`.
13. The `RelatedArticle` type, the `RelatedStories` component and the page layout stay as they are.

## Files likely to change

- `supabase/schema.sql`: the pgvector block (extension, column, index), the extended pending RPC, the new `match_related_articles` RPC, and grants. The header comment is updated.
- `lib/supabase/types.ts`: `article_analyses` Row/Insert/Update `embedding: string | null` / `embedding?: string | null`; `Functions.get_pending_analysis_articles` new Args/Returns (`PendingAnalysisArticleRow = ArticleRow & { needs_analysis: boolean }`); `Functions.match_related_articles`; export the new row types.
- `lib/supabase/queries/articles.ts`: `getPendingAnalysisArticles(limit, articleIds?)` returns `PendingAnalysisArticleRow[]`; new `getExistingArticleIds(ids)`; remove `getArticlesAnalysisStateByIds`; new `getRelatedArticles(articleId, embedding)`; `markArticleAnalyzed(id, { onlyIfUnset }?)`.
- `lib/supabase/queries/analyses.ts`: new `updateAnalysisEmbedding(articleId, embedding)`.
- `lib/ai/limits.ts`: `EMBEDDING_MODEL_ID = "gemini-embedding-001"`, `EMBEDDING_DIMENSIONS = 1536`, `MAX_EMBEDDING_INPUT_CHARS`, `EMBEDDING_CALL_TIMEOUT_MS`, `EMBEDDING_REQUESTS_PER_MINUTE`.
- `lib/ai/gemini.ts`: `getEmbeddingModel()`.
- **new** `lib/ai/embed-article.ts`: `embedArticle(input, { limiter, stopReason })` returns `{ status: "ok", embedding: string } | { status: "failed", reason, message } | { status: "stopped", reason }`, with the same classification helpers as `analyze-article.ts`. Shared 429/error helpers move to a small exported spot in `analyze-article.ts` (or a new `lib/ai/errors.ts`) instead of being duplicated.
- `lib/ai/analyze-article.ts`: `toAnalysisInsert(articleId, output, embedding)` includes `embedding`.
- `lib/pipeline/analysis-pipeline.ts`: second limiter, the two-path `processArticle`, the new outcome kind, the new selected-IDs source, and summary fields.
- `lib/news/article-details.ts`: `embedding` on `ArticleDetails`; the real `getRelatedArticles`.
- `app/news/[id]/page.tsx`: `related = analysis && article.embedding ? await getRelatedArticles(article.id, article.embedding) : []`.
- `AGENTS.md`: no change (the env table is unchanged).

## Implementation requirements

- TypeScript, no `any`, `server-only` on every new server module, small functions, and centralized limits.
- The route handler `app/api/analyze/route.ts` is unchanged (body, secret check and responses stay the same).
- Console logging, in the existing style:
  - `✓ "<title>": … , embedded`
  - `✓ "<title>": embedding backfilled`
  - `"<title>": embedding_<reason> (…); analysis saved, embedding pending`
  - at start: `pacing embeddings at 60 requests/min`
  - The final summary includes `articlesBackfilled`.
- The time budget and `stopReason` apply to embedding calls exactly as to analysis calls.
- Related-articles query errors on the details page should not break the page: catch the error, log `[news] related articles failed: …`, and render without the section.

## Security requirements

- Embedding and model calls run only on the server; `GEMINI_API_KEY` is used only in `lib/ai/gemini.ts`.
- The new function follows the schema's model: `security invoker`, `search_path = ''`, execute revoked from `public, anon, authenticated` and granted to `service_role`. RLS stays enabled with no policies.
- Embeddings are never sent to the browser: no client component receives `embedding`, and `RelatedArticle` has no embedding field.
- `POST /api/analyze` still requires `x-biasly-admin-secret`.

## Acceptance criteria

1. Re-running `supabase/schema.sql` on the existing DB succeeds. `article_analyses.embedding` exists as `vector(1536)`, and the IVFFlat cosine index exists.
2. After the SQL, existing analyses (embedding null) show up in `get_pending_analysis_articles` with `needs_analysis = false`, and articles without analysis rows show up with `needs_analysis = true`.
3. `POST /api/analyze` on those articles backfills embeddings without new analysis rows or analysis model calls. New articles get analysis + embedding in one pass, and `analyzed_at` is set only when both are saved.
4. A second `POST /api/analyze` reports 0 considered.
5. The details page shows up to 5 related articles (never the current one) ordered by similarity, and the section is hidden when the article has no embedding.
6. `npm run typecheck`, `npm run lint` and `npm run build` pass.

## Checks to run

- `npm run typecheck`
- `npm run lint`
- `npm run build` (routes and server modules change)

## Manual test steps (to share after implementation)

1. Supabase Dashboard → Database → Extensions → enable **vector** (schema `extensions`), or rely on the `create extension` line. Then SQL Editor → paste all of `supabase/schema.sql` → Run.
2. Verify:
   - `select column_name, udt_name from information_schema.columns where table_name = 'article_analyses' and column_name = 'embedding';` → `vector`.
   - `select indexname from pg_indexes where tablename = 'article_analyses';` → includes `article_analyses_embedding_idx`.
   - `select id, needs_analysis from public.get_pending_analysis_articles(10);` → existing analyzed articles appear with `false`.
3. `npm run dev`, then in PowerShell:
   ```powershell
   Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/analyze -Headers @{ "x-biasly-admin-secret" = "<BIASLY_ADMIN_SECRET>" } -ContentType "application/json" -Body '{}'
   ```
   Watch the dev server terminal for backfill/embedding lines. Repeat while `pendingRemaining` is `true`.
4. SQL: `select count(*) filter (where embedding is null) as missing, count(*) as total from public.article_analyses;` → `missing = 0`.
5. Open `http://localhost:3000`, click any article, and confirm the "Related Stories" section lists up to 5 other articles, then click one to navigate.
6. Hidden state: `update public.article_analyses set embedding = null where article_id = '<id>';`, reload `/news/<id>`, and confirm there is no related section. Re-run step 3 to backfill it.
7. Wrong secret → 401: the same command with a bad header value.
