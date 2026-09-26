import { Logo } from "@/components/brand/logo"

type SiteFooterProps = {
  year: number
}

function SiteFooter({ year }: SiteFooterProps) {
  return (
    <footer className="mt-16 bg-inverse text-white">
      <div className="container-page flex flex-col gap-3 py-8">
        <Logo variant="inverted" size="sm" className="self-start" />
        <p className="type-caption text-bias-center">Balanced news coverage powered by AI.</p>
      </div>
      <div className="border-t border-white/10">
        <p className="container-page py-3 type-caption text-bias-center">
          © {year} biasly News. All rights reserved.
        </p>
      </div>
    </footer>
  )
}

export { SiteFooter }
export type { SiteFooterProps }
