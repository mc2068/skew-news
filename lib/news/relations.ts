/**
 * PostgREST returns an embedded relation as an object or an array depending on
 * how it infers the relationship. Normalize to a single value or null.
 */
export function firstOrSelf<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null
  return value ?? null
}
