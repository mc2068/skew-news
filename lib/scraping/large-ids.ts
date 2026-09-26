/**
 * Oxylabs schedule, run and job IDs are 64-bit integers that JSON.parse would silently
 * round (AGENTS.md section 18). This wraps the named integer fields in quotes on the raw
 * response text, before any JSON.parse, so the exact digits survive as strings.
 * Escaped quotes (`\"id\"` inside a JSON string value) are left alone.
 */
export function quoteIntegerFields(rawText: string, fields: readonly string[]): string {
  if (fields.length === 0) return rawText
  const names = fields.map((field) => field.replace(/[^A-Za-z0-9_]/g, "")).join("|")
  const pattern = new RegExp(`(?<!\\\\)"(${names})"(\\s*:\\s*)(-?\\d+)(?=\\s*[,}\\]])`, "g")
  return rawText.replace(pattern, (_match, name: string, separator: string, digits: string) =>
    `"${name}"${separator}"${digits}"`,
  )
}
