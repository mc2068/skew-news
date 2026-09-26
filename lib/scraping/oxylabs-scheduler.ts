import "server-only"

import { z } from "zod"

import { quoteIntegerFields } from "@/lib/scraping/large-ids"
import { OXYLABS_RATE_LIMIT_BACKOFF_MS, OXYLABS_SCHEDULER_TIMEOUT_MS } from "@/lib/scraping/limits"
import { OxylabsError, getAuthHeader } from "@/lib/scraping/oxylabs-client"

// Oxylabs Scheduler + Push-Pull results (AGENTS.md section 18). Every response body is read
// as raw text and its 64-bit ID fields are quoted before JSON.parse.
const DATA_API_BASE = "https://data.oxylabs.io/v1"
const ID_FIELDS = ["schedule_id", "run_id", "id"] as const
const ERROR_BODY_LOG_CHARS = 300

const idString = z.string().regex(/^\d+$/)

const scheduleSchema = z.object({
  schedule_id: idString,
  active: z.boolean(),
  end_time: z.string().nullish(),
  next_run_at: z.string().nullish(),
})

const scheduleListSchema = z.object({ schedules: z.array(z.union([idString, z.number()])) })

const runsSchema = z.object({
  runs: z.array(
    z.object({
      run_id: idString,
      jobs: z.array(
        z.object({
          id: idString,
          result_status: z.string(),
          created_at: z.string().nullish(),
        }),
      ),
    }),
  ),
})

const resultsSchema = z.object({
  results: z
    .array(z.object({ content: z.unknown(), status_code: z.number().optional() }))
    .min(1),
})

/** One Oxylabs homepage job request inside a schedule. */
export type ScheduleItem = { source: "universal"; url: string; render?: "html" }

export type OxylabsSchedule = {
  scheduleId: string
  active: boolean
  /** ISO timestamp, or null when Oxylabs did not return one. */
  endTime: string | null
  nextRunAt: string | null
}

export type JobResultStatus = "pending" | "done" | "faulted"

export type ScheduledJob = {
  runId: string
  jobId: string
  resultStatus: JobResultStatus | string
  /** ISO timestamp, or null when missing. */
  createdAt: string | null
}

type RawResponse = { status: number; text: string }

/** Oxylabs timestamps look like "2026-09-21 03:00:00" (UTC). Returns ISO or null. */
export function parseOxylabsTimestamp(value: string | null | undefined): string | null {
  if (!value) return null
  const date = new Date(`${value.trim().replace(" ", "T")}Z`)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

/** Formats a date as the "YYYY-MM-DD HH:mm:ss" UTC string Oxylabs expects. */
export function formatOxylabsTimestamp(date: Date): string {
  return date.toISOString().slice(0, 19).replace("T", " ")
}

async function send(method: string, path: string, body?: unknown): Promise<Response> {
  return fetch(`${DATA_API_BASE}${path}`, {
    method,
    headers: {
      Authorization: getAuthHeader(),
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(OXYLABS_SCHEDULER_TIMEOUT_MS),
    cache: "no-store",
  })
}

/** Sends one request, retrying once on 429. Non-2xx statuses other than `allow` throw. */
async function request(
  method: string,
  path: string,
  options: { body?: unknown; allow?: readonly number[] } = {},
): Promise<RawResponse> {
  let response = await send(method, path, options.body)
  if (response.status === 429) {
    await new Promise((resolve) => setTimeout(resolve, OXYLABS_RATE_LIMIT_BACKOFF_MS))
    response = await send(method, path, options.body)
  }

  const text = await response.text()
  if (!response.ok && !options.allow?.includes(response.status)) {
    const detail = text.slice(0, ERROR_BODY_LOG_CHARS).trim()
    throw new OxylabsError(
      `Oxylabs ${method} ${path} failed with HTTP ${response.status}${detail ? `: ${detail}` : ""}`,
      response.status,
    )
  }
  return { status: response.status, text }
}

/** Quotes the given 64-bit ID fields on the raw text, then parses and validates. */
function parseBody<T>(
  text: string,
  schema: z.ZodType<T>,
  context: string,
  idFields: readonly string[] = ID_FIELDS,
): T {
  let json: unknown
  try {
    json = JSON.parse(quoteIntegerFields(text, idFields))
  } catch {
    throw new OxylabsError(`${context}: Oxylabs returned invalid JSON`)
  }
  const parsed = schema.safeParse(json)
  if (!parsed.success) throw new OxylabsError(`${context}: Oxylabs returned an unexpected response shape`)
  return parsed.data
}

function toSchedule(data: z.infer<typeof scheduleSchema>): OxylabsSchedule {
  return {
    scheduleId: data.schedule_id,
    active: data.active,
    endTime: parseOxylabsTimestamp(data.end_time),
    nextRunAt: parseOxylabsTimestamp(data.next_run_at),
  }
}

/** POST /v1/schedules */
export async function createSchedule(input: {
  cron: string
  items: ScheduleItem[]
  endTime: Date
}): Promise<OxylabsSchedule> {
  const { text } = await request("POST", "/schedules", {
    body: { cron: input.cron, items: input.items, end_time: formatOxylabsTimestamp(input.endTime) },
  })
  return toSchedule(parseBody(text, scheduleSchema, "createSchedule"))
}

/** GET /v1/schedules/{id}; null when Oxylabs does not know the schedule. */
export async function getSchedule(scheduleId: string): Promise<OxylabsSchedule | null> {
  const { status, text } = await request("GET", `/schedules/${scheduleId}`, { allow: [404] })
  if (status === 404) return null
  return toSchedule(parseBody(text, scheduleSchema, "getSchedule"))
}

/** GET /v1/schedules: every schedule ID on the account. */
export async function listScheduleIds(): Promise<string[]> {
  // The list holds bare IDs, not "key": value pairs, so quote array numbers too.
  const { text } = await request("GET", "/schedules")
  const quoted = text.replace(/([[,]\s*)(\d{10,})(?=\s*[,\]])/g, '$1"$2"')
  const data = parseBody(quoted, scheduleListSchema, "listScheduleIds")
  return data.schedules.map((id) => {
    if (typeof id === "string") return id
    if (!Number.isSafeInteger(id)) throw new OxylabsError("listScheduleIds: unquoted large schedule ID")
    return String(id)
  })
}

/** PUT /v1/schedules/{id}/state */
export async function setScheduleActive(scheduleId: string, active: boolean): Promise<void> {
  await request("PUT", `/schedules/${scheduleId}/state`, { body: { active } })
}

/** GET /v1/schedules/{id}/runs, flattened to jobs with their result status. Never /jobs. */
export async function getScheduleRuns(scheduleId: string): Promise<ScheduledJob[]> {
  const { text } = await request("GET", `/schedules/${scheduleId}/runs`)
  const data = parseBody(text, runsSchema, "getScheduleRuns")
  return data.runs.flatMap((run) =>
    run.jobs.map((job) => ({
      runId: run.run_id,
      jobId: job.id,
      resultStatus: job.result_status,
      createdAt: parseOxylabsTimestamp(job.created_at),
    })),
  )
}

/** GET /v1/queries/{id}/results?type=raw: the homepage HTML a completed job scraped. */
export async function fetchJobHtml(jobId: string): Promise<string> {
  const { text } = await request("GET", `/queries/${jobId}/results?type=raw`)
  // No IDs are read from this body, and quoting could touch JSON-escaped text inside the HTML.
  const result = parseBody(text, resultsSchema, "fetchJobHtml", []).results[0]

  if (result.status_code !== undefined && result.status_code >= 400) {
    throw new OxylabsError(`Scheduled job ${jobId} target returned HTTP ${result.status_code}`, result.status_code)
  }
  if (typeof result.content !== "string" || !result.content.trim()) {
    throw new OxylabsError(`Scheduled job ${jobId} returned empty content`)
  }
  return result.content
}
