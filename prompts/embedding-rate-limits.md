# Embedding Rate Limits — biasly News

## Goal

Stop `POST /api/analyze` from hitting the Gemini embedding quota (HTTP 429) on the free tier:

1. Send less text per embedding request (fewer tokens per minute).
2. Pace embedding requests more gently by default, and make the rate configurable with an optional `EMBEDDING_REQUESTS_PER_MINUTE` env variable (the same pattern as `ANALYSIS_REQUESTS_PER_MINUTE`).

Out of scope: batching with `embedMany`, switching providers, schema changes, retry-after-429 logic, UI.

## Background (observed)

- 2026-09-26 run: `articlesBackfilled: 1`, `failureReasons: { quota_exceeded: 4 }`, `durationMs: 3403`. Embeddings were paced at 60/min (one start per second). The first request succeeded; the second, about 1 s later, got a 429, and the run stopped as designed.
- A single diagnostic `embedContent` call a few minutes later returned HTTP 200 with 1536 values. The key, model and dimensions are fine and the daily cap is not used up. The binding limit is short-window (per minute) and tighter than 60 requests/min for this project.

## Skills read

- `AGENTS.md` sections 19, 20, 21 (the env table must stay in sync with `.env.example`; centralized limits).
- `.agents/skills/ai-sdk/SKILL.md`: checked the installed `@ai-sdk/google@4.0.82`:
  - `embed()` uses `:embedContent`; `embedMany()` uses `:batchEmbedContents` (`maxEmbeddingsPerCall = 100`).
  - The bundled docs (`docs/15-google.mdx`) say the single endpoint "typically has higher rate limits compared to the batch endpoint". **So batching is not adopted**; `embed()` stays.
- `.agents/skills/supabase/SKILL.md`: no DB change.

## Existing code inspected

- `lib/ai/limits.ts`: `MAX_EMBEDDING_INPUT_CHARS = 8_000` and the constant `EMBEDDING_REQUESTS_PER_MINUTE = 60`. `readClampedIntEnv` and `getAnalysisRequestsPerMinute()` show the env pattern.
- `lib/ai/embed-article.ts`: `buildEmbeddingInput` = title + raw text, cut to `MAX_EMBEDDING_INPUT_CHARS`.
- `lib/pipeline/analysis-pipeline.ts`: `embeddingLimiter: createRateLimiter(EMBEDDING_REQUESTS_PER_MINUTE)`; the embedding 429 warning and the start-of-run pacing log both use the constant.
- `.env.example` and AGENTS.md section 21 env table: `ANALYSIS_REQUESTS_PER_MINUTE` is documented there.

## Decisions / assumptions

1. **Shorter input**: `MAX_EMBEDDING_INPUT_CHARS = 2_000`, the title plus the opening of the article (about 500 tokens instead of about 2,000). The lead paragraphs carry the story's subject, which is what "related articles" needs. Existing embeddings (8,000-char input) stay; the mix is acceptable because both come from the same model and task type. Anyone who wants uniform vectors can null them and re-run backfill (a manual step, noted in the test steps).
2. **Default pace 10 requests/min** (one start every 6 s). This is below the observed failure pattern. It does not slow new articles: analysis runs at 5/min, and each new article needs one analysis and one embedding. Backfill-only runs do about 40 embeddings within the 240 s time budget, and `pendingRemaining: true` tells the caller to run again.
3. **`EMBEDDING_REQUESTS_PER_MINUTE`** is optional, clamped to 1..1000, read by `getEmbeddingRequestsPerMinute()` in `lib/ai/limits.ts`. It is server only. It goes in `.env.example` (commented default 10) and in the AGENTS.md section 21 table.
4. **429 behavior unchanged**: the first 429 still stops model calls for the run and leaves articles pending. The warning prints the configured rate.
5. `embed()` stays; `embedMany` is not used (see Skills read).

## Files likely to change

- `lib/ai/limits.ts`: `MAX_EMBEDDING_INPUT_CHARS = 2_000`. Replace the `EMBEDDING_REQUESTS_PER_MINUTE` constant with `DEFAULT_EMBEDDING_REQUESTS_PER_MINUTE = 10`, `MAX_EMBEDDING_REQUESTS_PER_MINUTE = 1000` and `getEmbeddingRequestsPerMinute()`. Update the comment on the input limit.
- `lib/pipeline/analysis-pipeline.ts`: read the rate once in `runAnalysis`, store it on `RunState` (`embeddingRequestsPerMinute`), and use it for the limiter, the start log and the 429 warning.
- `.env.example`: add the commented `EMBEDDING_REQUESTS_PER_MINUTE=10` block next to `ANALYSIS_REQUESTS_PER_MINUTE`.
- `AGENTS.md` section 21 table: add the `EMBEDDING_REQUESTS_PER_MINUTE` row ("Optional; Gemini embedding requests per minute per analysis run (default 10)", server only).

`lib/ai/embed-article.ts` needs no code change; it already uses `MAX_EMBEDDING_INPUT_CHARS`.

## Implementation requirements

- Follow the existing `getAnalysisRequestsPerMinute()` pattern exactly; no `any`; the route handler is unchanged.
- The start log reads `pacing embeddings (gemini-embedding-001) at N requests/min` with the configured N.

## Security requirements

- No change. The new env variable is server-only and is not a secret. `GEMINI_API_KEY` handling is unchanged.

## Acceptance criteria

1. With no env override, the run logs `... at 10 requests/min`; with `EMBEDDING_REQUESTS_PER_MINUTE=20` in `.env.local` (after a dev server restart), it logs 20.
2. A backfill run on the 4 pending articles completes without `quota_exceeded`, and `articlesBackfilled` goes up.
3. `.env.example` and the AGENTS.md table both list `EMBEDDING_REQUESTS_PER_MINUTE`.
4. `npm run typecheck` and `npm run lint` pass; `npm run build` passes.

## Checks to run

- `npm run typecheck`
- `npm run lint`
- `npm run build`

## Manual test steps (to share after implementation)

1. Restart `npm run dev` (env and limits are read at start).
2. In PowerShell:
   ```powershell
   Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/analyze `
     -Headers @{ "x-biasly-admin-secret" = "<BIASLY_ADMIN_SECRET>" } `
     -ContentType "application/json" -Body '{}'
   ```
   In the dev server terminal, expect `pacing embeddings (gemini-embedding-001) at 10 requests/min`, then about one `✓ "...": embedding backfilled` every 6 s. Repeat while `pendingRemaining` is `True`.
3. SQL: `select count(*) filter (where embedding is null) as missing, count(*) from public.article_analyses;` → `missing = 0`.
4. Open an article page and confirm "Related Stories" appears.
5. If a 429 still appears, copy the `[analyze] ✖ ... embedding_quota_exceeded (...)` line. Lower the rate with `EMBEDDING_REQUESTS_PER_MINUTE=5` in `.env.local`, restart, and re-run.
6. Optional, for uniform vectors: `update public.article_analyses set embedding = null;` then repeat step 2. This re-embeds everything with the shorter input; analyses are not re-run.
