import type { Metadata } from "next"
import { connection } from "next/server"
import { SignUp } from "@clerk/nextjs"

import { SiteFooter } from "@/components/layout/site-footer"
import { SiteHeader } from "@/components/layout/site-header"
import { UtilityBar } from "@/components/layout/utility-bar"

export const metadata: Metadata = {
  title: "Sign up — biasly News",
}

export default async function SignUpPage() {
  // Render per request so the utility bar date stays current.
  await connection()
  const now = new Date()

  return (
    <>
      <UtilityBar date={now} />
      <SiteHeader />

      <main className="container-page flex flex-1 items-center justify-center py-12 sm:py-16">
        <SignUp />
      </main>

      <SiteFooter year={now.getFullYear()} />
    </>
  )
}
