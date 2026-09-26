# Clerk Authentication — biasly News

## Goal

Add Clerk authentication to biasly with the current Clerk SDK (`@clerk/nextjs` v7, Core 3) on Next.js 16:

- The whole app is wrapped in `ClerkProvider`, themed to match the existing shadcn/biasly design system.
- There is a `proxy.ts` (Next.js 16 name for middleware) that runs `clerkMiddleware()`.
- Sign-in and sign-up pages live at `/sign-in` and `/sign-up`. The header's "Login" button already links to `/sign-in`, which returns a 404 today.
- The header shows **Login** when signed out and Clerk's `UserButton` (avatar menu with sign-out) when signed in.

Reading news stays public. Clerk does not gate the pipeline API routes. Those use the `x-biasly-admin-secret` header (AGENTS.md §15) and the cron route uses `CRON_SECRET` (§18), both implemented in later tasks.

## Skills read

- `AGENTS.md` (§1, §5, §6 no Supabase Auth, §15, §18, §21 env table and security)
- `.agents/skills/clerk/SKILL.md` (router → `clerk-setup`, `clerk-nextjs-patterns`, `clerk-custom-ui` shadcn theme)
- `clerk-setup`: provider placement inside `<body>`, `proxy.ts` for Next 16+, shadcn theme via `@clerk/ui`
- `clerk-nextjs-patterns` → `references/middleware-strategies.md` (public-first strategy)
- Official quickstart: https://clerk.com/docs/nextjs/getting-started/quickstart (`<Show when="signed-in|signed-out">`, `SignInButton`, `UserButton`)
- `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/proxy.md` (`middleware` is deprecated and renamed `proxy`, default export, `config.matcher`)

## Existing code inspected

- `package.json`: Next 16.3.6 and React 19.2.8. No `@clerk/*` installed yet. The latest versions are `@clerk/nextjs@7.9.7` and `@clerk/ui@1.36.0`.
- `.env.local` already contains `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY`, so no `clerk init` or key provisioning is needed.
- There is no `.env.example`, even though AGENTS.md §21 calls it the canonical env list. `.gitignore` has `.env*`, which would also ignore `.env.example`.
- `app/layout.tsx`: Poppins font and a `body` flex column. There is no provider yet.
- `components/layout/site-header.tsx`: a server component with a `Login` `Button` (`variant="secondary" size="md"`) that links to `/sign-in`.
- `app/page.tsx` and `app/news/[id]/page.tsx` each render `UtilityBar`, `SiteHeader` and `SiteFooter` themselves. There is no shared chrome layout.
- `app/globals.css` imports `tailwindcss`, `tw-animate-css` and `shadcn/tailwind.css`, and defines biasly tokens mapped to shadcn variables.
- `components.json` exists (shadcn `radix-nova`), so the Clerk shadcn theme applies.
- There is no `proxy.ts` or `middleware.ts`.

## Decisions / assumptions

1. **Public-first proxy.** `/`, `/news/[id]`, `/sign-in` and `/sign-up` are public. The product has no user-only pages yet, so the proxy protects no routes. It only runs `clerkMiddleware()` so `auth()` and `<Show>` work everywhere. It uses a `createRouteMatcher` list that starts empty, with a comment, so a future protected route is a one-line change.
2. **API routes are not Clerk-protected.** They are called by curl or Vercel Cron and use the admin secret or `CRON_SECRET`. The proxy matcher still includes `/(api|trpc)(.*)` so `auth()` is available if ever needed, but it never calls `auth.protect()` on them.
3. **Clerk's hosted components run on our own routes**, not the Account Portal: catch-all routes `app/sign-in/[[...sign-in]]/page.tsx` and `app/sign-up/[[...sign-up]]/page.tsx`. They are configured through the env vars `NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in`, `NEXT_PUBLIC_CLERK_SIGN_UP_URL=/sign-up`, `NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL=/` and `NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL=/`, as listed in AGENTS.md §21.
4. **Theme:** `@clerk/ui` `shadcn` theme plus `@import "@clerk/ui/themes/shadcn.css";` in `globals.css`. It picks up the existing shadcn CSS variables, so Clerk UI uses biasly colors and radius. Add `variables: { fontFamily: "var(--font-poppins)" }` so Clerk text uses Poppins.
5. **No Supabase user sync or webhooks.** No tables need a user reference yet, so none is added.
6. **`.env.example`** is created with every variable from the AGENTS.md §21 table (placeholder values, and no `CRON_SECRET`). `.gitignore` gets a `!.env.example` line so it can be committed.

## Files likely to change

- `package.json` / `package-lock.json`: add `@clerk/nextjs`, `@clerk/ui`
- `proxy.ts` (new, project root)
- `app/layout.tsx`: wrap children in `ClerkProvider` inside `<body>`
- `app/globals.css`: add the Clerk shadcn CSS import
- `app/sign-in/[[...sign-in]]/page.tsx` (new)
- `app/sign-up/[[...sign-up]]/page.tsx` (new)
- `components/layout/site-header.tsx`: signed-out Login and signed-in `UserButton`
- `.env.local`: append the four `NEXT_PUBLIC_CLERK_*` URL vars. Existing keys are not touched.
- `.env.example` (new), `.gitignore` (`!.env.example`)

## Implementation requirements

### Install
`npm install @clerk/nextjs @clerk/ui`

### `proxy.ts`
```ts
import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server"

// Pages that require a signed-in user. Pipeline API routes are protected by
// admin/cron secrets inside their handlers, not by Clerk.
const isProtectedRoute = createRouteMatcher([])

export default clerkMiddleware(async (auth, req) => {
  if (isProtectedRoute(req)) await auth.protect()
})

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
}
```
If `createRouteMatcher([])` has a type problem, drop the matcher and use a plain `clerkMiddleware()` with the same comment. Do not add any protected route.

> **Applied during implementation:** `@clerk/nextjs@7.9.7` logs that `createRouteMatcher` is deprecated in favor of resource-based `auth()` checks inside pages/routes, so `proxy.ts` uses a plain `clerkMiddleware()` with the same matcher.

### `app/layout.tsx`
- `import { ClerkProvider } from "@clerk/nextjs"` and `import { shadcn } from "@clerk/ui/themes"`.
- `<body className="flex min-h-full flex-col"><ClerkProvider appearance={{ theme: shadcn, variables: { fontFamily: "var(--font-poppins)" } }}>{children}</ClerkProvider></body>`. `ClerkProvider` goes inside `<body>` and must not wrap `<html>`.
- `ClerkProvider` renders no wrapper DOM element, so the body flex-column layout (the footer pushed down by `main.flex-1`) keeps working. Verify this visually.

### `app/globals.css`
Add `@import "@clerk/ui/themes/shadcn.css";` directly after the existing `@import "shadcn/tailwind.css";`.

### Sign-in / sign-up pages
- Server components that render the site chrome, like other pages: `UtilityBar`, `SiteHeader` (no `activeNav`), then `<main className="container-page flex flex-1 items-center justify-center py-12 sm:py-16">` containing `<SignIn />` / `<SignUp />` from `@clerk/nextjs`, then `SiteFooter`.
- Call `await connection()` so the utility-bar date is per-request, which matches the home page.
- `metadata`: title `"Sign in — biasly News"` / `"Sign up — biasly News"`.
- Do not pass `path`/`routing` props. The env vars cover it.

### Header (`components/layout/site-header.tsx`)
- Keep it a server component. `Show` and `UserButton` from `@clerk/nextjs` are client components and can be rendered from a server component.
- Replace the single Login button with:
  ```tsx
  <Show when="signed-out">
    <Button asChild variant="secondary" size="md"><Link href="/sign-in">Login</Link></Button>
  </Show>
  <Show when="signed-in">
    <UserButton />
  </Show>
  ```
- The Login button keeps its exact current styling. `UserButton` sits in the same right-aligned slot and is vertically centered in the 60px header, with no layout shift beyond the avatar/button width difference.

### Env
Append to `.env.local` without changing existing lines:
```
NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in
NEXT_PUBLIC_CLERK_SIGN_UP_URL=/sign-up
NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL=/
NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL=/
```
Create `.env.example` with every variable in the AGENTS.md §21 table and empty/placeholder values. Omit `CRON_SECRET` and add a comment that Vercel injects it.

## UI / visual expectations

- Sign-in and sign-up pages show the normal utility bar, header and footer. The Clerk card is centered horizontally and vertically in the remaining space, with 48px vertical padding (64px at `sm+`).
- The Clerk card uses the shadcn theme: biasly primary (`#0d0d0f` near-black) buttons, `border` token borders, the shared radius, and Poppins text. There are no one-off colors.
- On mobile (360px) the card fits inside the 16px page gutter with no horizontal scroll.
- The header on `/sign-in` and `/sign-up` has no active nav underline.

## Security requirements

- `CLERK_SECRET_KEY` stays server-only. It is never referenced in client components or `NEXT_PUBLIC_*`.
- Server code imports from `@clerk/nextjs/server`. Client and shared components import from `@clerk/nextjs`.
- No Supabase Auth is used anywhere.
- Clerk is not used to authorize pipeline routes, and the admin/cron secret model is unchanged.
- Nothing in `.env.local` is printed or committed. `.env.example` contains no real values.

## Acceptance criteria

- `npm run typecheck`, `npm run lint` and `npm run build` pass.
- `/` and `/news/<id>` load while signed out, with no redirect.
- The signed-out header shows "Login", and clicking it opens `/sign-in` with the Clerk SignIn card inside the site chrome.
- `/sign-up` renders the Clerk SignUp card, and the sign-in card's "Sign up" link goes there.
- After sign-in or sign-up the user lands on `/`, and the header shows the `UserButton` avatar instead of Login.
- Signing out from the `UserButton` menu returns the header to "Login".
- Static assets (`/placeholder-article.svg`, fonts, `_next/*`) are not affected by the proxy.
- There are no Clerk "missing publishable key" or "clerkMiddleware not detected" errors in the dev terminal or browser console.

## Checks to run

- `npm run typecheck`
- `npm run lint`
- `npm run build` (new routes, a proxy, and a provider change)
- Optional: `npx -y clerk@latest doctor`

## Manual test steps (to share after implementation)

1. `npm run dev`, then open http://localhost:3000. The page loads signed out and the header shows **Login**.
2. Click **Login**. You land on `/sign-in` with the Clerk card centered and styled like the site.
3. Click "Sign up", create an account (email or OAuth, whatever is enabled in the Clerk dashboard), and complete verification.
4. You are redirected to `/`. The header now shows your avatar.
5. Open a news details page. It still works while signed in.
6. Click the avatar, then **Sign out**. The header shows **Login** again.
7. Visit `/sign-in` directly while signed out and sign in with the account you just created. You are redirected to `/`.
8. Resize to about 360px wide on `/sign-in` and check that there is no horizontal scroll and the card fits.
