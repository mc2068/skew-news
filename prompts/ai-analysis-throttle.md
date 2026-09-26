# AI Analysis Throttling for the Gemini Free Tier — biasly News

## Goal

Make `POST /api/analyze` (and the future cron pipeline) work within the Gemini free tier. The limit is **5 requests per minute** (`generate_content_free_tier_requests, limit: 5, model: gemini-3.8-flash`).

1. Pace Gemini calls to at most `ANALYSIS_REQUESTS_PER_MINUTE` (default 5) per run.
2. Stop the run cleanly as soon as Gemini reports quota exhaustion (HTTP 429) instead of failing every remaining pending article.

Out of scope: billing changes, model changes, UI, cron, embeddings.

## Background (observed)

A full run on 2026-09-26 considered 66 articles: 7 analyzed, 59 failed with `model_error`. The dev server log shows 54 × `You exceeded your current quota … limit: 5` and 6 × `This model is currently experiencing high demand` (503). The cause: 5 concurrent calls per batch, each with 2 SDK retries (`maxRetries` default 2), exhaust 5 requests/minute immediately. No bad data was saved; the failed articles are still pending.

## Skills read

- `AGENTS.md` §19 (batching allowed only to avoid timeouts; pending check; logging), §21 (env table must stay in sync with `.env.example`; centralized limits; typed results).
- `.agents/skills/ai-sdk/SKILL.md`: verify against the installed SDK. Checked in `node_modules`:
  - `ai` exports `APICallError` (from `@ai-sdk/provider`), with `statusCode?: number`, `isRetryable`, and `responseBody?`.
  - `generateText` accepts `maxRetries` (default 2). With `maxRetries: 0`, a failed call throws the `APICallError` itself instead of a `RetryError` wrapper.
- `.agents/skills/supabase/SKILL.md`: no DB change.

## Existing code inspected

- `lib/ai/analyze-article.ts`: `generateAnalysis` calls `generateText` with SDK default retries. `analyzeArticle` retries once on invalid output and maps every other error to `model_error`.
- `lib/pipeline/analysis-pipeline.ts`: `runBatch` runs a batch with `Promise.all`; `runBatches` loops until the source is empty, the limit is reached, or the 240 s budget is spent.
- `lib/ai/limits.ts`: `getAnalysisBatchSize()` env pattern.

## Decisions / assumptions

1. **Rate limiter per run**: new `lib/ai/rate-limiter.ts` exports `createRateLimiter(requestsPerMinute)` → `{ acquire(): Promise<void> }`. Request *starts* are spaced at least `60_000 / rpm` ms apart, and concurrent callers are served in order. One limiter is created in `runAnalysis` and passed to `analyzeArticle`. Every model request, **including the invalid-output retry**, calls `acquire()` first. Separate runs at the same moment (cron + manual) are not coordinated. That is an accepted limitation.
2. **`ANALYSIS_REQUESTS_PER_MINUTE`**: an optional env variable, default 5, clamped to 1..1000, read by `getAnalysisRequestsPerMinute()` in `lib/ai/limits.ts`. A paid tier can raise it.
3. **SDK retries off** (`maxRetries: 0`): SDK retries would bypass the limiter and burn quota. Transient errors (503 high demand, network) fail that article as `model_error`. It stays pending and the next run retries it.
4. **Quota detection**: `APICallError.isInstance(error) && error.statusCode === 429` → failure reason `quota_exceeded` (new, separate from `model_error`).
5. **Stop on quota**: the first `quota_exceeded` sets a run-level flag. Articles in the current batch that have not yet started their model call skip it and are marked failed `quota_exceeded` without calling Gemini. No further batches start. Summary: `stoppedReason: "quota_exceeded"`, `pendingRemaining: true`. The console prints a warning naming the limit.
6. **Summary** gets an optional `stoppedReason?: "time_budget" | "quota_exceeded"`. `time_budget` is set when the 240 s budget stops the run. Status rules are unchanged: a quota stop with some articles analyzed is `completed_with_errors`, and with none analyzed is `failed`.
7. **Batching unchanged**: batch size stays 5 and `Promise.all` stays. The limiter serializes request starts, so a batch of 5 at 5 RPM takes about 48–60 s. At the default 5 RPM a run analyzes about 20 articles within the 240 s budget. The response's `pendingRemaining: true` tells the caller to run again.

## Files likely to change

- **new** `lib/ai/rate-limiter.ts`
- `lib/ai/limits.ts`: `DEFAULT_ANALYSIS_REQUESTS_PER_MINUTE = 5`, `MAX_ANALYSIS_REQUESTS_PER_MINUTE = 1000`, `getAnalysisRequestsPerMinute()`.
- `lib/ai/analyze-article.ts`: accepts a `RateLimiter` and a `shouldStop()` check; `maxRetries: 0`; `quota_exceeded` reason.
- `lib/pipeline/analysis-pipeline.ts`: creates the limiter, holds the quota flag, sets `stoppedReason`, and logs the pacing at start (`5 requests/min`).
- `.env.example` + AGENTS.md §21 env table: add `ANALYSIS_REQUESTS_PER_MINUTE` ("Optional; Gemini requests per minute per analysis run (default 5, free tier)", server only).

## Implementation requirements

- `analyzeArticle(input, { limiter, shouldStop })`: before each attempt, return failed `quota_exceeded` without calling Gemini if `shouldStop()` is true; otherwise `await limiter.acquire()`, then call.
- The limiter uses one promise chain plus `setTimeout`; no `any`; `server-only` is not needed (pure), but the module is only imported from server modules.
- Keep the route handler unchanged.
- Log lines: `pacing Gemini calls at N requests/min`, and on quota `⚠ Gemini quota exceeded (N requests/min limit); stopping run, pending articles stay queued`.

## Security requirements

- No change to secrets handling. The raw quota error text goes only to the server console, never to the response (the summary carries only reason codes).

## Acceptance criteria

- With the default env, a full run makes at most 5 Gemini requests in any 60 s window (request start timestamps in the console are ≥ 12 s apart).
- No `quota_exceeded` or `model_error` from rate limiting in a normal free-tier run. Remaining work shows as `pendingRemaining: true`, `stoppedReason: "time_budget"`.
- If the quota is hit anyway (e.g. the daily free-tier limit), the run stops within the current batch with `stoppedReason: "quota_exceeded"`, and no more Gemini calls are made.
- Running the route repeatedly drains the pending queue to 0.

## Checks to run

- `npm run typecheck`, `npm run lint`, `npm run build`.

## Manual test steps (PowerShell)

```powershell
$headers = @{ "x-biasly-admin-secret" = "<your BIASLY_ADMIN_SECRET>" }
Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/analyze -Headers $headers -TimeoutSec 310 | ConvertTo-Json -Depth 5
```

- Watch the dev server terminal: `✓` lines about 12 s apart and no quota errors.
- Repeat while `pendingRemaining` is `True`. Then check the pending count with the SQL from `prompts/ai-analysis.md`.
