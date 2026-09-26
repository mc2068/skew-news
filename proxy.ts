import { clerkMiddleware } from "@clerk/nextjs/server"

// Makes auth state available to pages and routes; no route is protected here.
// Pages needing a signed-in user must check `auth()` themselves. Pipeline API
// routes are protected by admin/cron secrets inside their handlers, not by Clerk.
export default clerkMiddleware()

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
}
