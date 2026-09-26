import "server-only"

type SupabaseServerEnv = {
  url: string
  serviceRoleKey: string
}

function requireEnv(name: string): string {
  const value = process.env[name]?.trim()
  if (!value) throw new Error(`Missing ${name}. Add it to .env.local (see .env.example).`)
  return value
}

/** Server-only Supabase settings. Never import from client components. */
export function getSupabaseServerEnv(): SupabaseServerEnv {
  return {
    url: requireEnv("NEXT_PUBLIC_SUPABASE_URL"),
    serviceRoleKey: requireEnv("SUPABASE_SERVICE_ROLE_KEY"),
  }
}
