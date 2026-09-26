import "server-only"

import { z } from "zod"

import {
  OXYLABS_PLAIN_TIMEOUT_MS,
  OXYLABS_RATE_LIMIT_BACKOFF_MS,
  OXYLABS_RENDER_TIMEOUT_MS,
} from "@/lib/scraping/limits"

const REALTIME_ENDPOINT = "https://realtime.oxylabs.io/v1/queries"

const realtimeResponseSchema = z.object({
  results: z
    .array(
      z.object({
        content: z.string(),
        status_code: z.number(),
        url: z.string().optional(),
      }),
    )
    .min(1),
})

export type FetchedPage = {
  html: string
  finalUrl: string
  statusCode: number
}

/** A failed Oxylabs request or a target page that did not return usable HTML. */
export class OxylabsError extends Error {
  readonly status: number | null

  constructor(message: string, status: number | null = null) {
    super(message)
    this.name = "OxylabsError"
    this.status = status
  }
}

export function getAuthHeader(): string {
  const username = process.env.OXY_WSA_USERNAME?.trim()
  const password = process.env.OXY_WSA_PASSWORD?.trim()
  if (!username || !password) {
    throw new OxylabsError("Missing OXY_WSA_USERNAME or OXY_WSA_PASSWORD. Add them to .env.local.")
  }
  return `Basic ${Buffer.from(`${username}:${password}`).toString("base64")}`
}

async function postQuery(url: string, render: boolean): Promise<Response> {
  return fetch(REALTIME_ENDPOINT, {
    method: "POST",
    headers: { Authorization: getAuthHeader(), "Content-Type": "application/json" },
    body: JSON.stringify({ source: "universal", url, ...(render ? { render: "html" } : {}) }),
    signal: AbortSignal.timeout(render ? OXYLABS_RENDER_TIMEOUT_MS : OXYLABS_PLAIN_TIMEOUT_MS),
    cache: "no-store",
  })
}

/** Fetches one page's HTML through the Oxylabs Realtime API. Retries once on a 429. */
export async function fetchPageHtml(
  url: string,
  options: { render?: boolean } = {},
): Promise<FetchedPage> {
  const render = options.render ?? false

  let response = await postQuery(url, render)
  if (response.status === 429) {
    await new Promise((resolve) => setTimeout(resolve, OXYLABS_RATE_LIMIT_BACKOFF_MS))
    response = await postQuery(url, render)
  }

  if (!response.ok) {
    throw new OxylabsError(`Oxylabs request failed with HTTP ${response.status}`, response.status)
  }

  const parsed = realtimeResponseSchema.safeParse(await response.json())
  if (!parsed.success) throw new OxylabsError("Oxylabs returned an unexpected response shape")

  const result = parsed.data.results[0]
  if (result.status_code >= 400) {
    throw new OxylabsError(`Target page returned HTTP ${result.status_code}`, result.status_code)
  }
  if (!result.content.trim()) throw new OxylabsError("Target page returned empty content")

  return { html: result.content, finalUrl: result.url ?? url, statusCode: result.status_code }
}
