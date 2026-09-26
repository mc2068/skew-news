import Link from "next/link"
import { Show, UserButton } from "@clerk/nextjs"

import { Logo } from "@/components/brand/logo"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

type SiteHeaderProps = {
  /** Nav item for the current page; omit when the page has no nav item. */
  activeNav?: "home"
}

function SiteHeader({ activeNav }: SiteHeaderProps) {
  const homeActive = activeNav === "home"


  return (
    <header className="border-b border-border bg-bg-primary">
      <div className="container-page flex h-15 items-center justify-between gap-6">
        <div className="flex h-full items-center gap-8 sm:gap-10">
          <Link href="/" aria-label="biasly News home" className="rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/30">
            <Logo size="sm" />
          </Link>
          <nav aria-label="Main" className="h-full">
            <ul className="flex h-full items-center">
              <li className="h-full">
                <Link
                  href="/"
                  aria-current={homeActive ? "page" : undefined}
                  className={cn(
                    "relative flex h-full items-center text-[13px] font-medium outline-none focus-visible:underline",
                    homeActive
                      ? "text-text-primary after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-text-primary"
                      : "text-text-secondary hover:text-text-primary"
                  )}
                >
                  Home
                </Link>
              </li>
            </ul>
          </nav>
        </div>

        <Show when="signed-out">
          <Button asChild variant="secondary" size="md">
            <Link href="/sign-in">Login</Link>
          </Button>
        </Show>
        <Show when="signed-in">
          <UserButton />
        </Show>
      </div>
    </header>
  )
}

export { SiteHeader }
export type { SiteHeaderProps }
