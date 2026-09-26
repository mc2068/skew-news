# Oxylabs Scheduler + Vercel Cron — biasly News

## Goal

Implement automatic scraping and analysis (AGENTS.md sections 9, 14, 15, 18, 19, 21):

1. `POST /api/oxylabs/schedules` syncs Oxylabs schedules: one hourly schedule per active source homepage. It recreates schedules that have expired or gone missing, deactivates schedules for inactive sources, and deactivates orphaned schedules on Oxylabs.
2. `GET /api/oxylabs/schedules` lists the stored schedule rows.
3. `GET /api/oxylabs/runs` lists the stored job-processing rows (`oxylabs_schedule_runs`).
4. `POST /api/oxylabs/scheduled-results/process` processes completed Oxylabs job results on demand through the shared **scrape-to-insert pipeline** (section 9).
5. `GET /api/cron/pipeline` runs two steps in order, even if step one fails: processing of scheduled results, then AI analysis. It is protected by `CRON_SECRET`.
6. `vercel.json` registers the Vercel Cron trigger.

Out of scope: UI changes, `GET /api/logs`, schema changes, new sources, and new parsing rules.

## Skills read

- `AGENTS.md`: sections 5 and 7–9 (layers, tables, source selection, pipeline and shared rules), 14–18 (methods, admin secret, manual scraping, test output, Scheduler), 19 (analysis runs after processing), and 21–22 (security, env vars, checks).
- `.agents/skills/oxylabs-web-scraper/SKILL.md` **does not exist**. The Oxylabs skill in the repo is `.agents/skills/web-scraper-api/SKILL.md` (+ `examples.md`). It covers Basic auth with `OXY_WSA_USERNAME` / `OXY_WSA_PASSWORD`, the `https://data.oxylabs.io/v1` Push-Pull base, the `universal` source, `render: "html"`, and the `results[].content` response shape.
- `.agents/skills/supabase/SKILL.md`: keep the service role server-only, keep RLS on (already on for both scheduler tables), and verify after changes.
- **Live Oxylabs Scheduler docs** (fetched as section 18 requires, `developers.oxylabs.io/products/web-scraper-api/features/scheduler`):
  - `POST /v1/schedules` takes `{ cron, items: [job params…], end_time: "YYYY-MM-DD HH:mm:ss" }`, and all three fields are required. It responds with `{ schedule_id: <int64>, active, items_count, cron, end_time, next_run_at: "YYYY-MM-DD HH:mm:ss", links }`.
  - `GET /v1/schedules` → `{ schedules: ["<id>", …] }` (IDs come back as strings).
  - `GET /v1/schedules/{id}` → the same fields as create, plus `stats`. An unknown ID returns `404`.
  - `GET /v1/schedules/{id}/runs` → `{ runs: [{ run_id: <int>, jobs: [{ id: <int64>, create_status_code, result_status: "pending"|"done"|"faulted", created_at, result_created_at }], success_rate }] }`.
  - `PUT /v1/schedules/{id}/state` with body `{ "active": false|true }` returns `202` with an empty body.
  - Invalid parameters return `422` with a `detail` field.
- **Live Push-Pull docs:** `GET https://data.oxylabs.io/v1/queries/{job_id}/results?type=raw` → `{ results: [{ content, status_code, url, job_id, … }] }`.
- **Live Vercel docs** (cron management, function duration):
  - Vercel sends `Authorization: Bearer <CRON_SECRET>` **only when `CRON_SECRET` is set in the Vercel project's environment variables**.
  - Cron jobs are GET requests. Vercel does not retry failed runs; delivery is best effort and may be duplicated, so runs must be idempotent.
  - **Hobby: cron may run at most once per day; a more frequent expression fails the deploy. Vercel invokes it at any point within the scheduled hour.**
  - Hobby functions are limited to a maximum duration of 300 s.
- `node_modules/next/dist/docs/.../route-segment-config/maxDuration.md`: `export const maxDuration = <seconds>` in the route file.

## Existing code inspected

- `supabase/schema.sql` / `lib/supabase/types.ts`: `oxylabs_schedules` (`source_id` unique, `oxylabs_schedule_id text` unique, `cron_expression`, `is_active`, `next_run_at`, `updated_at`) and `oxylabs_schedule_runs` (`schedule_id`, `oxylabs_run_id text`, `oxylabs_job_id text` unique, `result_status`, `processed_at`) already exist. Both store IDs as text, and RLS plus service-role grants are already in place. **No schema change is needed.**
- `lib/pipeline/scrape-pipeline.ts`: `runScrapePipeline({ sources, perSourceLimit, getHomepageHtml, scope })` is the shared pipeline. Its `HomepageHtmlProvider` hook was built for the Scheduler. It has no time budget yet.
- `lib/pipeline/manual-scrape.ts`: `resolveSources()` (section 8 selection, private) and `recordRun()` write to the logs table.
- `lib/pipeline/analysis-pipeline.ts`: `runAnalysis(input)` can already be reused by the cron route. Its time budget is the fixed constant `ANALYSIS_TIME_BUDGET_MS = 240_000`.
- `lib/scraping/oxylabs-client.ts`: Realtime client; `getAuthHeader()` is private; `OxylabsError`.
- `lib/scraping/limits.ts`, `lib/api/admin-auth.ts` (`requireAdminSecret`, timing-safe), `lib/api/read-json-body.ts`, `lib/supabase/queries/{sources,logs}.ts`, and `lib/supabase/errors.ts`: reused.
- `proxy.ts`: `clerkMiddleware()` protects no routes, so the API routes protect themselves.
- `.env.example`: already notes that `CRON_SECRET` must not go in `.env.local`. There is no `vercel.json` yet.
- Node 24 locally.

## Decisions / assumptions

1. **Vercel Hobby (free) plan (user answer).** `vercel.json` uses a **daily** cron: `"15 6 * * *"`. On Hobby, Vercel may fire it anywhere between 06:00 and 06:59 UTC. This deliberately departs from section 18's "15 minutes past every hour", which Hobby cannot deploy. The prompt and final notes say that on Pro the only change needed is `"schedule": "15 * * * *"` (optionally with `CRON_MAX_DURATION` raised).
2. **Oxylabs schedules stay hourly** (`"0 * * * *"`), as section 18 requires. The daily cron processes, for each source, **the newest `done` job not yet processed**. Older unprocessed `done` jobs for that source are recorded as processed with `superseded: true` in the run log, so they are never re-fetched. Older homepage snapshots mostly overlap the newest one, and fetching 24 results per source would not fit in 300 s. You can call the manual process route more often if you need finer coverage.
   - Cost note: hourly Oxylabs jobs keep billing 24 jobs per source per day even though only one is used per day. The schedule cron is one constant (`OXYLABS_SCHEDULE_CRON`) if you want to lower it later.
3. **Sources (user answer):** all active sources, and up to 5 inserted articles per source per processed job (`DEFAULT_PER_SOURCE_LIMIT`). The manual process route accepts optional `sourceNames` / `perSourceLimit` using the same Zod schema as `/api/scrape`. The cron route always uses the defaults.
4. **Large-integer safety (section 18).** A helper, `quoteIntegerFields(rawText, ["schedule_id", "run_id", "id"])`, rewrites `"key": 123…` into `"key": "123…"` **on the raw response text before `JSON.parse`**. The regex is `/"(schedule_id|run_id|id)"\s*:\s*(-?\d+)/g`. Zod schemas then accept these fields only as digit strings. A number is never converted back into an ID.
5. **Processing reads `/runs`, never `/jobs`.** It flattens `runs[].jobs[]`, keeps jobs whose `created_at` is within `SCHEDULED_JOB_MAX_AGE_HOURS = 24` (Oxylabs keeps results for a limited time), and then:
   - `done` → candidate for processing, newest `created_at` first.
   - `faulted` → recorded with `result_status: "faulted"` and `processed_at = now()`, so it shows in `/api/oxylabs/runs` and is never retried.
   - `pending` → ignored this run.
   - Jobs whose `oxylabs_job_id` is already in `oxylabs_schedule_runs` are skipped. That lookup is chunked at 15 IDs per `.in()`.
6. **Job HTML** comes from `GET /v1/queries/{job_id}/results?type=raw`, specifically `results[0].content`. An empty body or a target `status_code >= 400` throws `OxylabsError`, which fails only that source. The raw homepage HTML is never saved as an article; it only feeds `getHomepageHtml`.
7. **Recording jobs.** After the pipeline returns, each processed job is upserted into `oxylabs_schedule_runs` with `onConflict: "oxylabs_job_id"`, `result_status`, and `processed_at = now()`. A source that ran but errored (e.g. results fetch failed) is still recorded as processed, and the error goes to the logs table. A source **skipped for time budget** is not recorded, so the next run picks it up.
8. **Idempotency.** A duplicated cron delivery can at worst re-run a job. Article dedupe (the URL existence check plus unique constraints) keeps that harmless. No lock is added.
9. **Time budgets** (Hobby max 300 s). The constants live in `lib/scraping/limits.ts`:
   - `runScrapePipeline` gains an optional `timeBudgetMs`. Once the elapsed time reaches it, no new source or detail wave starts. Remaining sources return `{ skipped: "time_budget" }` and never call the HTML provider.
   - `runAnalysis` gains an optional `timeBudgetMs` in `AnalysisRunInput`. It defaults to the existing `ANALYSIS_TIME_BUDGET_MS`, and the `/api/analyze` body schema is unchanged.
   - Manual process route: `maxDuration = 300`, scrape budget `SCHEDULED_SCRAPE_TIME_BUDGET_MS = 200_000`.
   - Cron route: `maxDuration = 300`. The scrape budget is `CRON_SCRAPE_TIME_BUDGET_MS = 120_000`. The analysis budget is `max(CRON_MIN_ANALYSIS_BUDGET_MS = 30_000, CRON_ANALYSIS_DEADLINE_MS = 200_000 − elapsed)`. This leaves headroom for one in-flight Oxylabs (60 s) or Gemini call.
   - **Known limit on Hobby:** at the default 5 Gemini requests per minute, one ~2-minute daily analysis window handles only about 8–10 articles. Six sources can insert up to 30 a day, so a backlog builds. Unfinished articles stay pending and are picked up by the next run or by `POST /api/analyze`. This is reported in the cron summary as `pendingRemaining`.
10. **Sync route behavior** (all active sources):
    - Active source with no row → `POST /v1/schedules` with `{ cron: "0 * * * *", items: [{ source: "universal", url: listing_url, render?: "html" when strategy.renderHomepage }], end_time: now + 365 days }`. The new row is inserted with `oxylabs_schedule_id` (taken from the raw text), `cron_expression`, and `next_run_at`, which is parsed as UTC.
    - Active source with a row → `GET /v1/schedules/{id}`:
      - `404`, or the schedule's `end_time` is in the past → create a new schedule and **update** the row's `oxylabs_schedule_id`; the old one becomes an orphan and is handled below.
      - `active: false` → `PUT state {active:true}`.
      - Either way, refresh `next_run_at` and `is_active = true`.
    - A row whose source is now inactive → `PUT state {active:false}` and set `is_active = false`.
    - **Orphans (section 18):** after all creates, `GET /v1/schedules`, compare with every `oxylabs_schedule_id` in the DB, and `PUT state {active:false}` for each Oxylabs ID not in the DB. `PUT` is idempotent, so already-inactive orphans are simply deactivated again.
    - Per-source errors are caught and reported without stopping the others. The response is a summary: `created`, `recreated`, `reactivated`, `unchanged`, `deactivated`, `orphansDeactivated`, `errors[]`, `durationMs`. The same summary is written to `logs` with scope `scheduler`.
    - Joined-table filters (the `sources.is_active` filter on schedule rows) are applied **in JavaScript**, per the section 21 gotcha.
11. **Read routes** (`GET /api/oxylabs/schedules`, `GET /api/oxylabs/runs`) **also require `x-biasly-admin-secret`**, because they expose internal billing and schedule IDs. They are read-only. `/api/oxylabs/runs` returns the 100 newest rows with source name, newest first.
12. **Processing does not auto-sync schedules.** Sync is its own one-time step (section 18, "Two separate one-time setups"). If an active source has no schedule row, processing logs `⚠ <source>: no schedule — run POST /api/oxylabs/schedules` and counts it in `sourcesWithoutSchedule`.
13. **Cron auth** (`lib/api/cron-auth.ts`):
    - When `process.env.NODE_ENV === "development"`, the check is skipped and a warning is logged once per request.
    - Otherwise it requires `CRON_SECRET` to be set and the `authorization` header to equal `Bearer ${CRON_SECRET}`, compared timing-safe. A missing secret or a mismatch returns `401`.
    - `BIASLY_ADMIN_SECRET` is never used for this route.
    - Correction to AGENTS.md's "injected automatically": the user must add `CRON_SECRET` in Vercel → Project → Settings → Environment Variables, after which Vercel sends it on each cron call. The final notes include this step. `CRON_SECRET` is not added to `.env.local`.
14. **Cron pipeline result.** The route returns `{ status, scheduledProcessing: <summary | { error }>, analysis: <AnalysisRunSummary>, durationMs }`, with HTTP `200` unless both steps failed (`500`). One `logs` row is written with scope `cron`.
15. **Oxylabs client split.** `getAuthHeader()` in `oxylabs-client.ts` is exported and reused. Scheduler calls go in a new `server-only` module; Realtime code is not touched. Each Scheduler request uses `AbortSignal.timeout(OXYLABS_SCHEDULER_TIMEOUT_MS = 30_000)` and `cache: "no-store"`, and gets one retry after `OXYLABS_RATE_LIMIT_BACKOFF_MS` on `429`.

## Files likely to change

- `lib/scraping/limits.ts`: add `OXYLABS_SCHEDULE_CRON = "0 * * * *"`, `OXYLABS_SCHEDULE_LIFETIME_DAYS = 365`, `OXYLABS_SCHEDULER_TIMEOUT_MS`, `SCHEDULED_JOB_MAX_AGE_HOURS`, `SCHEDULED_SCRAPE_TIME_BUDGET_MS`, `CRON_SCRAPE_TIME_BUDGET_MS`, `CRON_ANALYSIS_DEADLINE_MS`, `CRON_MIN_ANALYSIS_BUDGET_MS`.
- `lib/scraping/oxylabs-client.ts`: export `getAuthHeader`.
- **new** `lib/scraping/large-ids.ts`: `quoteIntegerFields(rawText, fields)`.
- **new** `lib/scraping/oxylabs-scheduler.ts` (`server-only`):
  - `createSchedule({ cron, items, endTime })` → `{ scheduleId, nextRunAt }`
  - `getSchedule(id)` → `{ scheduleId, active, endTime, nextRunAt } | null` (on 404)
  - `listScheduleIds()` → `string[]`
  - `setScheduleActive(id, active)`
  - `getScheduleRuns(id)` → `ScheduledJob[]` (`{ runId, jobId, resultStatus, createdAt }`)
  - `fetchJobHtml(jobId)` → `string`
  - Zod-validated responses, and `OxylabsError` on failure.
- **new** `lib/supabase/queries/schedules.ts`:
  - `getSchedulesWithSources()`
  - `insertSchedule()`
  - `updateSchedule(id, patch)`
  - `getAllOxylabsScheduleIds()`
  - `getProcessedJobIds(jobIds)` (chunks of 15)
  - `recordScheduleJobs(rows)` (upsert)
  - `getRecentScheduleRuns(limit)`
- `lib/pipeline/manual-scrape.ts`: export `resolveSources` and `SourceSelectionError` (the latter already exported) for reuse; no behavior change.
- `lib/pipeline/scrape-pipeline.ts`:
  - `timeBudgetMs?` option.
  - `SourceRunResult.skipped?: "time_budget"`.
  - Summary gains `sourcesSkipped`.
  - `runStatus` ignores skipped sources.
- `lib/pipeline/analysis-pipeline.ts`: `timeBudgetMs?` on `AnalysisRunInput`, stored in `RunState`, used by `stopReason`.
- **new** `lib/pipeline/schedule-sync.ts`: `syncSchedules()` → `ScheduleSyncSummary`.
- **new** `lib/pipeline/scheduled-processing.ts`: `processScheduledResults({ sourceNames?, perSourceLimit?, timeBudgetMs })` → `ScheduledProcessingSummary`. This is the scrape summary plus `jobsProcessed`, `jobsSuperseded`, `jobsFaulted`, `jobsPending`, `sourcesWithoutSchedule`.
- **new** `lib/pipeline/cron-pipeline.ts`: `runCronPipeline()`.
- **new** `lib/api/cron-auth.ts`: `requireCronSecret(request)`.
- **new** `app/api/oxylabs/schedules/route.ts` (`GET`, `POST`)
- **new** `app/api/oxylabs/runs/route.ts` (`GET`)
- **new** `app/api/oxylabs/scheduled-results/process/route.ts` (`POST`)
- **new** `app/api/cron/pipeline/route.ts` (`GET`)
- **new** `vercel.json`
- `AGENTS.md`: no change. (Its Hobby-plan conflict is explained in the final notes; I will not edit it without asking.)

## Implementation requirements

1. **Route handlers stay thin:** auth → parse body with Zod → call a pipeline function → return JSON. All routes run on the Node runtime (default). The process and cron routes set `maxDuration = 300`, the sync route sets `maxDuration = 120`, and the read routes use the default.
2. **Layering:**
   - Oxylabs HTTP lives only in `lib/scraping/oxylabs-scheduler.ts`.
   - Supabase access lives only in `lib/supabase/queries/schedules.ts`.
   - Orchestration lives in `lib/pipeline/*`.
   - Parsing and validation are reused unchanged.
3. **Scheduled processing flow** (`processScheduledResults`):
   1. Resolve sources (all active by default).
   2. Load schedule rows; keep active rows whose source is in the selected set (filtered in JS).
   3. For each schedule, `getScheduleRuns` → classify jobs (decision 5) → pick the newest unprocessed `done` job. Oxylabs errors for one schedule fail only that source.
   4. Record faulted jobs.
   5. Call `runScrapePipeline({ sources: sourcesWithJob, perSourceLimit, timeBudgetMs, scope: "scheduler", getHomepageHtml: (source) => fetchJobHtml(jobBySource.get(source.id).jobId) })`.
   6. Record processed and superseded jobs for every non-skipped source.
   7. Write the summary to `logs` (scope `scheduler`).
   8. Print the console summary, using the same run logger.
4. **Run logging:** the existing per-source and summary console output comes from `runScrapePipeline`. Add `[scheduler]` lines for:
   - schedules loaded;
   - for each source: the chosen job ID, how many older jobs were superseded, and pending/faulted counts;
   - sources skipped for time budget.
5. `runCronPipeline()`:
   - Logs `[cron] pipeline started`.
   - Step 1 runs inside `try/catch`, and any error is captured as `{ error }`.
   - Step 2 (`runAnalysis({ timeBudgetMs })`) **always** runs.
   - Logs `[cron] pipeline completed` and the summary object, then writes one `logs` row.
6. `vercel.json`:
   ```json
   {
     "$schema": "https://openapi.vercel.sh/vercel.json",
     "crons": [{ "path": "/api/cron/pipeline", "schedule": "15 6 * * *" }]
   }
   ```
7. **Types:** no `any`. Every Oxylabs response goes through a Zod schema after `quoteIntegerFields`, and IDs are typed `string`.
8. Keep the existing manual `/api/scrape` and `/api/analyze` behavior identical. The new optional parameters default to current values.

## Security requirements

- **Admin secret:** every `/api/oxylabs/*` route requires `x-biasly-admin-secret` through `requireAdminSecret`, which returns `401` when the header is missing or wrong.
- **Cron secret:** `/api/cron/pipeline` accepts only `Authorization: Bearer ${CRON_SECRET}` (timing-safe comparison) outside development. It never accepts `BIASLY_ADMIN_SECRET` and never reads a secret from the query string.
- **Server-only code:** Oxylabs credentials, the service role, and Gemini stay in `server-only` modules, and nothing new is imported by client components.
- **No secrets in responses or logs:** responses and logs never echo secrets or credentials. Oxylabs error bodies are truncated to 300 characters before logging.

## Acceptance criteria

- `POST /api/oxylabs/schedules` (with the admin secret):
  - creates exactly one Oxylabs schedule per active source and stores its exact ID;
  - a second call creates nothing (`unchanged` = number of active sources);
  - deactivates any Oxylabs schedule not in the DB.
- Stored `oxylabs_schedule_id` values match the IDs Oxylabs lists in `GET /v1/schedules` digit for digit.
- `GET /api/oxylabs/schedules` and `GET /api/oxylabs/runs` return rows. Without the secret they return `401`.
- `POST /api/oxylabs/scheduled-results/process`, after at least one hourly Oxylabs run has completed:
  - fetches only `done` jobs through `/runs`;
  - inserts only valid, non-duplicate articles;
  - records the processed jobs.
- A second call right after processes 0 jobs, because they are already recorded.
- Before any job is `done`, the process route returns `jobsPending > 0`, `articlesInserted: 0`, and no error.
- `GET /api/cron/pipeline` locally (`npm run dev`, no header) runs processing and then analysis, and returns both summaries. With `npm run start` and no Bearer header it returns `401`.
- If step 1 throws (e.g. bad Oxylabs credentials), step 2 still runs and its summary is returned.
- The whole cron run finishes within 300 s.
- `npm run typecheck`, `npm run lint`, and `npm run build` pass.

## Checks to run

- `npm run typecheck`
- `npm run lint`
- `npm run build` (new routes and config)

## Manual test steps (to share after implementation)

These are PowerShell 5.1 commands using `Invoke-RestMethod`. Start with `npm run dev` and watch that terminal for `[scheduler]`, `[scrape]`, `[analyze]`, and `[cron]` logs.

```powershell
$h = @{ "x-biasly-admin-secret" = "<BIASLY_ADMIN_SECRET from .env.local>" }

# 1. One-time: create/sync Oxylabs schedules (one per active source)
Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/oxylabs/schedules -Headers $h | ConvertTo-Json -Depth 6

# 2. Stored schedules
Invoke-RestMethod -Uri http://localhost:3000/api/oxylabs/schedules -Headers $h | ConvertTo-Json -Depth 6

# 3. After the next top of the hour (+ a few minutes): process completed jobs
Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/oxylabs/scheduled-results/process -Headers $h -ContentType "application/json" -Body '{}' -TimeoutSec 320 | ConvertTo-Json -Depth 6
#    optional body: '{"sourceNames":["BBC News","NPR"],"perSourceLimit":3}'

# 4. Processed job rows
Invoke-RestMethod -Uri http://localhost:3000/api/oxylabs/runs -Headers $h | ConvertTo-Json -Depth 6

# 5. Full cron pipeline locally (secret check skipped in dev)
Invoke-RestMethod -Uri http://localhost:3000/api/cron/pipeline -TimeoutSec 320 | ConvertTo-Json -Depth 8

# 6. Auth checks: expect 401
Invoke-RestMethod -Uri http://localhost:3000/api/oxylabs/runs
```

Deployment (one-time):

1. In Vercel, go to Project → Settings → Environment Variables and add `CRON_SECRET` (a random string of 16+ characters), plus every variable from `.env.example`.
2. Deploy.
3. Check Settings → Cron Jobs. It should list `/api/cron/pipeline` on `15 6 * * *`; use **Run** to trigger it once.
4. On Pro, change the schedule to `15 * * * *` and redeploy.
