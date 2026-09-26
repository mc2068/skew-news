# AI Article Analysis Pipeline — biasly News

## Goal

Implement AI article analysis end to end (AGENTS.md sections 5, 14, 15, 17, 19, 21):

1. `POST /api/analyze`, protected by `x-biasly-admin-secret`, analyzes every article that has no `article_analyses` row (the **pending-analysis check**), in configurable batches, until none remain or the time budget runs out.
2. Each article is analyzed with **Gemini 3.8 Flash** (originally 2.5 Flash; Google no longer serves it to new keys) through the Vercel AI SDK (`generateText` + `Output.object` with a Zod schema), validated, retried once on invalid output, and saved to `article_analyses`. `articles.analyzed_at` is set only after the analysis row is saved.
3. Neat console progress per batch, a final summary object returned in the response and written to the `logs` table.
4. The analysis runner lives in `lib/pipeline/` as a reusable function, so the future cron route (section 18) can call it directly.
5. AGENTS.md and `.env.example` switch the AI provider from OpenAI to Google Gemini (user decision).

Out of scope: embeddings / pgvector / related articles (section 20), Oxylabs Scheduler, cron route, `GET /api/logs`, any UI change.

## Skills read

- `AGENTS.md`: sections 5 (layers), 7 (analysis fields), 14–15 (POST + admin secret), 17 (test output), 19 (analysis rules, framing rules, pending-analysis check), 21–22 (security, env, checks).
- `.agents/skills/supabase/SKILL.md`: service role stays server-only; RLS already on with no anon grants; verify with a real query after changes; pin package versions. No schema change is needed, so there is no migration.
- `.agents/skills/ai-sdk/SKILL.md`: never write AI SDK code from memory; use the docs bundled with the installed version. `ai` is not installed yet, so `ai@7.0.116`, `@ai-sdk/google@4.0.82` (and `@ai-sdk/openai` for comparison) were unpacked into the scratchpad and their bundled docs read:
  - `ai/docs/03-ai-sdk-core/10-generating-structured-data.mdx`: `generateText({ model, output: Output.object({ schema }), prompt })` and read `result.output`. On parse or schema-validation failure `generateText` rejects with `NoObjectGeneratedError`; a missing output throws `NoOutputGeneratedError` when `.output` is accessed. Both are exported from `ai`.
  - `ai/docs/03-ai-sdk-core/25-settings.mdx`: `maxRetries` (transport retries, default 2), `abortSignal`, `timeout`, `system`, `temperature`.
  - `@ai-sdk/google/docs`: `createGoogle({ apiKey })` (the key defaults to `GOOGLE_GENERATIVE_AI_API_KEY`, so we pass `GEMINI_API_KEY` explicitly). Structured outputs are on by default. The Google schema is an OpenAPI 3.0 subset with **no unions**, so the Zod schema must use plain objects, enums, numbers, strings, and arrays only. `gemini-3.8-flash` is in the provider's model list.
  - Peer dependency: `zod ^3.25.76 || ^4.1.8`. The project has `zod@4.6.5`. Node `>=22`; local Node is 24.19.0.
- `node_modules/next/dist/docs/` route handler + `maxDuration` notes (already applied in `app/api/scrape/route.ts`, reused here).

## Existing code inspected

- `supabase/schema.sql`: `article_analyses` already has every section 19 column. `bias_score` is a **generated column** (`(right - left) / 100`), so it must never be inserted. There is a check constraint that the percentages sum to 100, `sentiment_score`/`confidence` are `numeric(4,3)`, and `article_id` is unique. `get_pending_analysis_articles(p_limit)` already implements the LEFT JOIN pending check, oldest `scraped_at` first. **No schema change needed.**
- `lib/supabase/types.ts`: `ArticleRow`, `ArticleAnalysisInsert` (no `bias_score`), `SentimentLabel`, `FramingLabel`. No change needed.
- `lib/supabase/queries/articles.ts`: `getPendingAnalysisArticles(limit)` (RPC) and `markArticleAnalyzed(id)` are reused as-is.
- `lib/supabase/queries/analyses.ts`: `insertArticleAnalysis(analysis)` returns `inserted | duplicate`. Reused as-is.
- `lib/supabase/queries/logs.ts`: `writeLog` never throws. Reused.
- `lib/pipeline/run-logger.ts`: `createRunLogger(scope)`, `tally()`. Reused for console progress and failure-reason counts.
- `lib/api/admin-auth.ts`: `requireAdminSecret(request)`. Reused.
- `app/api/scrape/route.ts`: pattern for a thin POST route: admin check → Zod `strictObject` body → pipeline call → JSON summary. It has a local `readJsonBody` helper that the analyze route also needs.
- `lib/supabase/env.ts`: `requireEnv` pattern with a clear missing-env message.
- `.env.example` / `.env.local`: only `GEMINI_API_KEY` exists (under a stale `# OpenAI` comment); no `OPENAI_API_KEY`. `BIASLY_ADMIN_SECRET` is set.
- `lib/news/framing.ts`: UI already shows the "AI-estimated" disclaimer; the details page reads `disclaimer` from the DB.

## Decisions / assumptions

1. **Provider (user decision): Google Gemini via `@ai-sdk/google`, model `gemini-3.8-flash`, key `GEMINI_API_KEY`.** The model ID lives in one constant (`ANALYSIS_MODEL_ID`) and is saved to `article_analyses.model`.
2. **AGENTS.md update (user decision)**: replace OpenAI references with Google Gemini:
   - §3 `ai-sdk` bullet → "Vercel AI SDK and Google Gemini provider (`@ai-sdk/google`) usage".
   - §6 tech stack "OpenAI provider" → "Google Gemini provider (`@ai-sdk/google`)".
   - §20 embeddings "OpenAI text-embedding-3-small" → "Gemini `gemini-embedding-001` with `outputDimensionality: 1536`" (keeps `vector(1536)` unchanged).
   - §21 "OpenAI credentials" / "OpenAI/model calls" → "Gemini credentials" / "Gemini/model calls"; env table row `OPENAI_API_KEY` → `GEMINI_API_KEY` ("AI analysis and embeddings").
   - `.env.example`: comment `# OpenAI` → `# Google Gemini (AI analysis + embeddings)`; keep `GEMINI_API_KEY=`.
3. **Packages** (exact pins, per the supabase skill's supply-chain rule): `ai@7.0.116`, `@ai-sdk/google@4.0.82`. `zod@4.6.5` is already a direct dependency.
4. **Zod output schema (model-facing, camelCase, no unions)**:
   - `summary`: string, 2–4 neutral sentences.
   - `sentimentScore`: number −1..1; `sentimentLabel`: enum `positive | neutral | negative`.
   - `politicalFramingLabel`: enum `left | center | right | mixed | unclear`.
   - `leftPercentage`, `centerPercentage`, `rightPercentage`: integers 0..100.
   - `confidence`: number 0..1.
   - `framingNotes`: string (2–5 sentences citing wording/emphasis evidence from the text).
   - `loadedTerms`: array of strings (max 10, each ≤ 60 chars, exact phrases from the article; may be empty).
   - Refinements on the same schema, so the SDK's validation rejects them and triggers our retry: the percentages must **sum to exactly 100**, and a directional label (`left`/`center`/`right`) must be (tied for) the highest percentage. `mixed`/`unclear` are always allowed.
   - Every field gets a `.describe()` so the model sees the rules in the schema too.
   - No silent "fixing" of bad output (e.g. no rescaling percentages). Invalid output is retried once, then the article is marked failed for this run and nothing is saved.
5. **Prompt design**: a `system` prompt stating the rules from section 19: use article text evidence only, never infer from the source name (the **source name is not sent** to the model), use `unclear` with low confidence when evidence is weak, the label matches the strongest percentage unless confidence is low or percentages are close, and the summary is neutral. The user prompt contains only the title and the cleaned `raw_text`, truncated to `MAX_ANALYSIS_INPUT_CHARS = 20_000`.
6. **Disclaimer is a fixed server-side constant**, not model output, so it is always accurate: `"Political framing and sentiment are AI-estimated from the article text and are not objective truth."`
7. **Rounding before insert**: `sentiment_score` and `confidence` rounded to 3 decimals (matches `numeric(4,3)`); `bias_score` is not sent (generated column).
8. **Retries**: SDK transport retries stay at the default (`maxRetries` not set). Our own **one** extra attempt applies only to `NoObjectGeneratedError` / `NoOutputGeneratedError` (invalid or missing structured output). Other errors (auth, quota, network after SDK retries) fail that article with reason `model_error` and are not retried by us. Per-call `timeout` is `ANALYSIS_CALL_TIMEOUT_MS = 60_000`.
9. **Batching**: `ANALYSIS_BATCH_SIZE` env (default 5, clamped 1..20), read in one helper. Articles in a batch are analyzed concurrently (`Promise.all`, so batch size = concurrency); batches run sequentially.
10. **No infinite loop on failures**: failed/skipped articles stay pending in the DB (they have no analysis row), so each run keeps an in-memory `attemptedIds` set. Each batch fetch asks the RPC for `batchSize + attemptedIds.size` rows and drops the attempted ones. The run ends when the filtered batch is empty.
11. **Time budget**: the route has `maxDuration = 300`. The runner stops **starting** new batches after `ANALYSIS_TIME_BUDGET_MS = 240_000` and reports `pendingRemaining: true` so the caller can run it again. This is batching "only to avoid timeouts" (section 19).
12. **Request modes** (body is optional; empty body = analyze all pending):
    - `{}` → all pending articles (subject to the time budget).
    - `{ "limit": N }` (1..500) → at most N articles analyzed this run.
    - `{ "articleIds": [...] }` (1..50 UUIDs) → only those articles, and only if still pending. Already-analyzed IDs are reported as `skipped` (`already_analyzed`), unknown IDs as `skipped` (`not_found`).
    - `limit` and `articleIds` together → `400`.
13. **Selected-IDs pending check**: new query `getPendingArticlesByIds(ids)` selects `articles` with an embedded `article_analyses ( id )` using `.in("id", ids)` and keeps rows whose embedded analysis is `null` **in JavaScript**. This follows the AGENTS.md "joined table filter gotcha" and is still the LEFT JOIN semantics: not based on `analyzed_at`.
14. **Skipped vs failed**:
    - `skipped`: not sent to the model. Reasons: `insufficient_text` (cleaned `raw_text` < `MIN_ANALYSIS_TEXT_CHARS = 300`), `already_analyzed`, `not_found`, and `duplicate` (the insert hit the unique `article_id` because another run saved it first; `analyzed_at` is still stamped, since the row exists).
    - `failed`: `invalid_output` (after the retry), `model_error`, `save_failed`.
15. **`analyzed_at` repair**: an article that is pending but already has `analyzed_at` set (analysis row manually deleted) is treated as pending and gets a fresh timestamp after the new analysis is saved.
16. **Logs table**: one row, scope `analyze`, level `info` (completed), `warn` (completed_with_errors), or `error` (failed), with the summary as `metadata`.
17. **Shared JSON body helper**: move `readJsonBody` from `app/api/scrape/route.ts` into `lib/api/read-json-body.ts` and use it in both routes (no behavior change for scrape).

## Files likely to change

- `package.json` / `package-lock.json`: add `ai@7.0.116`, `@ai-sdk/google@4.0.82` (exact).
- `AGENTS.md`: provider edits listed in decision 2 (sections 3, 6, 20, 21 only).
- `.env.example`: Gemini comment.
- **new** `lib/ai/limits.ts`: `ANALYSIS_MODEL_ID`, `DEFAULT_ANALYSIS_BATCH_SIZE = 5`, `MAX_ANALYSIS_BATCH_SIZE = 20`, `MAX_ANALYSIS_LIMIT = 500`, `MAX_ANALYSIS_ARTICLE_IDS = 50`, `MAX_ANALYSIS_INPUT_CHARS`, `MIN_ANALYSIS_TEXT_CHARS`, `ANALYSIS_CALL_TIMEOUT_MS`, `ANALYSIS_TIME_BUDGET_MS`, `getAnalysisBatchSize()`.
- **new** `lib/ai/gemini.ts`: `server-only`; lazily builds the `createGoogle({ apiKey })` provider from `GEMINI_API_KEY` with a clear missing-env error; exports `getAnalysisModel()`.
- **new** `lib/ai/analysis-schema.ts`: the Zod schema from decision 4 and its inferred `ArticleAnalysisOutput` type.
- **new** `lib/ai/analyze-article.ts`: `server-only`; `analyzeArticle({ title, rawText })` → `{ status: "ok"; output } | { status: "failed"; reason; message }`. It holds the system prompt, truncation, and one retry on invalid output.
- **new** `lib/ai/to-analysis-insert.ts` (or a function inside `analyze-article.ts`): maps the output + article ID → `ArticleAnalysisInsert` (snake_case, rounding, fixed disclaimer, model name).
- **new** `lib/pipeline/analysis-pipeline.ts`: `runAnalysis(input)` → `AnalysisRunSummary`. It covers batching, `attemptedIds`, the time budget, per-article save + `markArticleAnalyzed`, console logging, the summary, and the `writeLog` call.
- `lib/supabase/queries/articles.ts`: add `getPendingArticlesByIds(ids)`.
- **new** `lib/api/read-json-body.ts`; `app/api/scrape/route.ts` imports it.
- **new** `app/api/analyze/route.ts`: thin POST handler.

## Implementation requirements

### Analysis run (per batch, in order)

1. Load the next batch: `getPendingAnalysisArticles(batchSize + attemptedIds.size)` → drop attempted IDs → take `min(batchSize, remainingLimit)`. In `articleIds` mode, the whole pending set is loaded once via `getPendingArticlesByIds` and sliced into batches.
2. Log `batch N: X articles`.
3. For each article (concurrently within the batch):
   - add to `attemptedIds`;
   - `rawText.trim().length < MIN_ANALYSIS_TEXT_CHARS` → skipped `insufficient_text`;
   - `analyzeArticle` → on failure, count `failed` with its reason and log `✖ <title short> — <reason>`;
   - map to insert → `insertArticleAnalysis` → `inserted` or `duplicate` → `markArticleAnalyzed(id)`; any thrown DB error → failed `save_failed`;
   - log `✓ <title short> — <sentiment>, <framing> (L/C/R), conf X`.
4. Log the batch totals: `batch N done: analyzed A, skipped S, failed F`.
5. Stop when the batch is empty, the `limit` is reached, or the time budget is spent (set `pendingRemaining`; in all-pending mode, check with one cheap `getPendingAnalysisArticles(attemptedIds.size + 1)` minus attempted).

### Summary object (returned by the route and saved to `logs`)

```ts
type AnalysisRunSummary = {
  status: "completed" | "completed_with_errors" | "failed"
  mode: "all_pending" | "limit" | "article_ids"
  model: string
  batchSize: number
  batches: { batch: number; analyzed: number; skipped: number; failed: number }[]
  articlesConsidered: number
  articlesAnalyzed: number
  articlesSkipped: number
  articlesFailed: number
  skipReasons: Record<string, number>
  failureReasons: Record<string, number>
  pendingRemaining: boolean
  durationMs: number
}
```

- `completed`: no failures. `completed_with_errors`: some analyzed and some failed. `failed`: nothing analyzed and at least one failure, or the run threw (e.g. missing `GEMINI_API_KEY`, pending query error).
- A run with zero pending articles is `completed` with all counts 0.

### `POST /api/analyze`

- `requireAdminSecret` first → `401`/`500` as it does today.
- Body via `readJsonBody`, validated with `z.strictObject({ limit?: int 1..500, articleIds?: uuid[] 1..50 })` plus a refine that rejects both at once → `400` with `z.flattenError`.
- `export const maxDuration = 300`.
- Response `200` with the summary, or `500` when `status === "failed"`. Unexpected throw → log server-side, `500 { error: "Analysis failed" }` (no stack or secrets in the response).

### Code standards

- `import "server-only"` in every `lib/ai/*` runtime module and in the pipeline.
- No `any`; explicit return types on exported functions; small functions; limits only in `lib/ai/limits.ts`.
- Verify every AI SDK import/option against `node_modules/ai/docs` and `node_modules/@ai-sdk/google/docs` after install (never from memory). If `createGoogle` or `Output.object` differ in the installed version, follow the installed docs.
- No UI changes. The UI keeps reading stored data only.

## Security requirements

- `GEMINI_API_KEY` is read only in `lib/ai/gemini.ts` (`server-only`), never `NEXT_PUBLIC_`, never logged, never returned.
- The Supabase service role is used only through the existing server-only client.
- `/api/analyze` requires `x-biasly-admin-secret` (timing-safe compare, existing helper). The secret is not accepted from the query string.
- Error responses never include model error bodies, keys, or stack traces. Detailed messages go to the server console / `logs` only.
- Article text is sent only to Gemini, as prompt content. The model output is validated before any DB write.

## Acceptance criteria

- `POST /api/analyze` without or with a wrong secret → `401`.
- An empty body analyzes all pending articles in batches of `ANALYSIS_BATCH_SIZE` (default 5) until none remain, and returns the summary.
- `{ "limit": 2 }` analyzes at most 2. `{ "articleIds": [...] }` analyzes only those pending IDs and reports the others as skipped. Sending both → `400`.
- Every saved `article_analyses` row has percentages summing to 100, a label consistent with decision 4, `sentiment_score`/`confidence` in range, the fixed disclaimer, and `model = 'gemini-3.8-flash'`. `bias_score` is computed by the DB.
- `analyzed_at` is set only for articles whose analysis row exists, and analyzed articles appear on the home page.
- Deleting one `article_analyses` row and re-running re-analyzes exactly that article (LEFT JOIN check, even though `analyzed_at` was set).
- An invalid model output is retried once. If it is still invalid, nothing is saved, the article counts as `failed: invalid_output`, and the run does not loop on it.
- A second run immediately after a full run reports 0 considered.
- The terminal shows per-batch progress and a final summary. One row is written to `logs` with scope `analyze`.
- AGENTS.md and `.env.example` reference Gemini / `GEMINI_API_KEY`, not OpenAI.

## Checks to run

- `npm run typecheck`
- `npm run lint`
- `npm run build` (new route + server modules + new packages)
- A live verification query after a manual run (supabase skill "verify your work"):
  `select count(*) filter (where aa.id is null) as pending, count(aa.id) as analyzed from articles a left join article_analyses aa on aa.article_id = a.id;`

## Manual test steps (to share after implementation)

1. Make sure `.env.local` has `GEMINI_API_KEY` and `BIASLY_ADMIN_SECRET`, then run `npm run dev` and watch that terminal for `[analyze]` progress.
2. Unauthorized check:
   `curl -i -X POST http://localhost:3000/api/analyze`
   → `401`.
3. Small run:
   `curl -X POST http://localhost:3000/api/analyze -H "Content-Type: application/json" -H "x-biasly-admin-secret: $BIASLY_ADMIN_SECRET" -d '{"limit":2}'`
4. Full run (all pending):
   `curl -X POST http://localhost:3000/api/analyze -H "x-biasly-admin-secret: $BIASLY_ADMIN_SECRET"`
   If `pendingRemaining` is `true`, run it again.
5. Selected IDs:
   `curl -X POST http://localhost:3000/api/analyze -H "Content-Type: application/json" -H "x-biasly-admin-secret: $BIASLY_ADMIN_SECRET" -d '{"articleIds":["<uuid>"]}'`
6. Invalid body: `-d '{"limit":2,"articleIds":["<uuid>"]}'` → `400`.
7. In Supabase SQL Editor, run the verification query above (pending should be 0 after a full run), and spot-check `select * from article_analyses order by created_at desc limit 5;`.
8. Open `http://localhost:3000`: analyzed articles appear with sentiment, framing label, L/C/R percentages and confidence. Open one to see the summary, framing notes, loaded terms and disclaimer.
9. LEFT JOIN check: `delete from article_analyses where article_id = '<uuid>';` then re-run step 4. Exactly 1 article is analyzed.
