import type { Metadata } from "next"
import { connection } from "next/server"
import { SignIn } from "@clerk/nextjs"

import { SiteFooter } from "@/components/layout/site-footer"
import { SiteHeader } from "@/components/layout/site-header"
import { UtilityBar } from "@/components/layout/utility-bar"

export const metadata: Metadata = {
  title: "Sign in — biasly News",
}

export default async function SignInPage() {
  // Render per request so the utility bar date stays current.
  await connection()
  const now = new Date()

  return (
    <>
      <UtilityBar date={now} />
      <SiteHeader />

      <main className="container-page flex flex-1 items-center justify-center py-12 sm:py-16">
        <SignIn />
      </main>

      <SiteFooter year={now.getFullYear()} />
    </>
  )
}
