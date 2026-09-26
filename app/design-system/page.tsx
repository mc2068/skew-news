import type { Metadata } from "next"
import {
  Bell,
  Bookmark,
  CalendarDays,
  ChartNoAxesCombined,
  CircleCheck,
  Clock,
  Ellipsis,
  ExternalLink,
  Info,
  Menu,
  Search,
  Share,
  SlidersHorizontal,
  Tag,
  User,
  type LucideIcon,
} from "lucide-react"

import { Logo } from "@/components/brand/logo"
import { NewsCard } from "@/components/news/news-card"
import { BiasMeter } from "@/components/ui/bias-meter"
import { Button } from "@/components/ui/button"
import { Chip } from "@/components/ui/chip"
import { cn } from "@/lib/utils"

export const metadata: Metadata = {
  title: "Design System · biasly News",
  robots: { index: false, follow: false },
}

/** Fixed reference time so the sample card renders deterministically. */
const SAMPLE_NOW = Date.parse("2026-06-01T12:00:00Z")

const COLOR_GROUPS: { title: string; swatches: { name: string; hex: string; className: string }[] }[] = [
  {
    title: "Primary",
    swatches: [
      { name: "Text Primary", hex: "#0D0D0F", className: "bg-text-primary" },
      { name: "Text Secondary", hex: "#6B7280", className: "bg-text-secondary" },
      { name: "Surface", hex: "#F6F6F6", className: "bg-surface" },
    ],
  },
  {
    title: "Semantic",
    swatches: [
      { name: "Left Bias", hex: "#B42318", className: "bg-bias-left" },
      { name: "Center", hex: "#E5E7EB", className: "bg-bias-center" },
      { name: "Right Bias", hex: "#1D4ED8", className: "bg-bias-right" },
    ],
  },
  {
    title: "Neutrals",
    swatches: [
      { name: "BG Primary", hex: "#FFFFFF", className: "bg-bg-primary" },
      { name: "BG Secondary", hex: "#F0F0F0", className: "bg-bg-secondary" },
      { name: "Border", hex: "#E5E7EB", className: "bg-border" },
      { name: "Divider", hex: "#E5E7EB", className: "bg-divider" },
    ],
  },
]

const TYPE_SCALE = [
  { style: "H1", use: "Page / Screen Title", size: "32px", weight: "Bold", lineHeight: "1.2", className: "type-h1" },
  { style: "H2", use: "Section Title", size: "24px", weight: "SemiBold", lineHeight: "1.3", className: "type-h2" },
  { style: "H3", use: "Card / Module Title", size: "20px", weight: "SemiBold", lineHeight: "1.3", className: "type-h3" },
  { style: "H4", use: "Subheading", size: "16px", weight: "Medium", lineHeight: "1.4", className: "type-h4" },
  { style: "Body Large", use: "Important content", size: "16px", weight: "Regular", lineHeight: "1.6", className: "type-body-lg" },
  { style: "Body Medium", use: "Body text", size: "14px", weight: "Regular", lineHeight: "1.6", className: "type-body" },
  { style: "Body Small", use: "Supporting text", size: "13px", weight: "Regular", lineHeight: "1.6", className: "type-body-sm" },
  { style: "Caption", use: "Labels, meta text", size: "11px", weight: "Regular", lineHeight: "1.4", className: "type-caption" },
]

const ICONS: { name: string; Icon: LucideIcon }[] = [
  { name: "Menu", Icon: Menu },
  { name: "Search", Icon: Search },
  { name: "Bookmark", Icon: Bookmark },
  { name: "Clock", Icon: Clock },
  { name: "Info", Icon: Info },
  { name: "Share", Icon: Share },
  { name: "External link", Icon: ExternalLink },
  { name: "Calendar", Icon: CalendarDays },
  { name: "Chart", Icon: ChartNoAxesCombined },
  { name: "Tag", Icon: Tag },
  { name: "User", Icon: User },
  { name: "Bell", Icon: Bell },
  { name: "Filters", Icon: SlidersHorizontal },
  { name: "Check", Icon: CircleCheck },
  { name: "More", Icon: Ellipsis },
]

const SPACING = [4, 8, 16, 24, 32, 40, 64]

const SHADOWS = [
  { name: "Small", value: "0px 1px 2px rgba(0,0,0,0.05)", className: "shadow-sm" },
  { name: "Medium", value: "0px 4px 12px rgba(0,0,0,0.08)", className: "shadow-md" },
  { name: "Large", value: "0px 12px 24px rgba(0,0,0,0.12)", className: "shadow-lg" },
]

const RADII = [
  { name: "Small", value: "4px", className: "rounded-sm" },
  { name: "Medium", value: "8px", className: "rounded-md" },
  { name: "Large", value: "12px", className: "rounded-lg" },
  { name: "Full", value: "9999px", className: "rounded-full" },
]

function Panel({ title, note, className, children }: { title: string; note?: string; className?: string; children: React.ReactNode }) {
  return (
    <section className={cn("min-w-0 rounded-lg border border-border bg-surface p-5 sm:p-6", className)}>
      <h2 className="border-b border-divider pb-3 text-[13px] leading-none font-semibold tracking-wide text-text-primary uppercase">
        {title}
        {note && <span className="ml-2 font-normal normal-case">{note}</span>}
      </h2>
      <div className="pt-5">{children}</div>
    </section>
  )
}

function SubLabel({ children }: { children: React.ReactNode }) {
  return <h3 className="mb-3 text-[11px] leading-none font-semibold tracking-wide text-text-primary uppercase">{children}</h3>
}

export default function DesignSystemPage() {
  return (
    <div className="flex min-h-full flex-col bg-bg-primary">
      <main className="container-page grid flex-1 grid-cols-1 gap-4 py-6 md:grid-cols-2 lg:grid-cols-12">
        <Panel title="Brand" className="lg:col-span-4">
          <div className="flex flex-col items-center gap-4 py-4 text-center">
            <Logo size="lg" />
            <p className="max-w-[16rem] type-body-lg text-text-secondary">Balanced news coverage, powered by AI.</p>
          </div>
        </Panel>

        <Panel title="Typography" className="md:col-span-2 lg:col-span-5 lg:row-span-2">
          <div className="grid gap-6 xl:grid-cols-[180px_1fr]">
            <div>
              <SubLabel>Font family</SubLabel>
              <p className="text-[32px] leading-tight font-semibold">Poppins</p>
              <p className="mt-3 type-body-sm text-text-secondary">
                Poppins is a modern geometric sans-serif typeface that ensures clarity and excellent readability.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[420px] text-left">
                <thead className="type-caption font-semibold uppercase">
                  <tr>
                    <th className="pb-3" colSpan={2}>Style</th>
                    <th className="pb-3">Size</th>
                    <th className="pb-3">Weight</th>
                    <th className="pb-3">Line height</th>
                  </tr>
                </thead>
                <tbody className="type-caption">
                  {TYPE_SCALE.map((t) => (
                    <tr key={t.style} className="align-middle">
                      <td className={cn("py-2 pr-3 whitespace-nowrap", t.style.startsWith("H") ? t.className : "font-semibold")}>{t.style}</td>
                      <td className="py-2 pr-3 text-text-secondary">{t.use}</td>
                      <td className="py-2 pr-3 font-medium">{t.size}</td>
                      <td className="py-2 pr-3">{t.weight}</td>
                      <td className="py-2">{t.lineHeight}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </Panel>

        <Panel title="UI Elements" className="md:col-span-2 lg:col-span-3 lg:row-span-2">
          <SubLabel>Buttons</SubLabel>
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <span className="w-20 type-body-sm font-medium">Primary</span>
              <Button>Button</Button>
              <Button disabled>Button</Button>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <span className="w-20 type-body-sm font-medium">Secondary</span>
              <Button variant="secondary">Button</Button>
              <Button variant="secondary" disabled>Button</Button>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <span className="w-20 type-body-sm font-medium">Outline</span>
              <Button variant="outline">Button</Button>
              <Button variant="outline" disabled>Button</Button>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <span className="w-20 type-body-sm font-medium">Text</span>
              <Button variant="text">Button</Button>
              <Button variant="text" disabled>Button</Button>
            </div>
          </div>

          <div className="mt-6">
            <SubLabel>Chip / Category</SubLabel>
            <div className="flex flex-wrap gap-2">
              <Chip interactive label="World Cup" />
              <Chip interactive label="IPL" />
              <Chip interactive label="Business & Markets" />
              <Chip interactive label="More" />
            </div>
          </div>

          <div className="mt-6">
            <SubLabel>Bias meter</SubLabel>
            <BiasMeter left={25} center={50} right={25} showScale />
          </div>
        </Panel>

        <Panel title="Colors" className="lg:col-span-4">
          <div className="flex flex-col gap-5">
            {COLOR_GROUPS.map((group) => (
              <div key={group.title}>
                <SubLabel>{group.title}</SubLabel>
                <div className="grid grid-cols-3 gap-4 sm:grid-cols-4">
                  {group.swatches.map((s) => (
                    <div key={s.name}>
                      <div className={cn("h-12 w-full max-w-16 rounded-sm border border-border", s.className)} />
                      <p className="mt-2 type-caption font-medium uppercase">{s.name}</p>
                      <p className="type-caption text-text-secondary">{s.hex}</p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Panel>

        <Panel title="Icons" className="lg:col-span-5">
          <ul className="grid grid-cols-5 gap-y-6">
            {ICONS.map(({ name, Icon }) => (
              <li key={name} className="flex justify-center">
                <Icon aria-label={name} className="size-6 text-text-primary" strokeWidth={2} />
              </li>
            ))}
          </ul>
          <p className="mt-6 type-body-sm text-text-secondary">Line style · 2px stroke · Rounded caps</p>
        </Panel>

        <Panel title="Card example" className="md:col-span-2 lg:col-span-7">
          <NewsCard
            title="Senate Passes Revised Infrastructure Bill After Weeks of Negotiation"
            href="/design-system"
            imageUrl="/placeholder-article.svg"
            sourceName="Example Source"
            publishedAt="2026-06-01T10:00:00Z"
            now={SAMPLE_NOW}
            summary="The bill includes new funding limits for regional transit and expanded oversight requirements for state agencies."
            sentimentLabel="neutral"
            framingLabel="center"
            leftPercentage={25}
            centerPercentage={50}
            rightPercentage={25}
            confidence={0.72}
          />
        </Panel>

        <Panel title="Spacing system" note="(4px base unit)" className="lg:col-span-4">
          <div className="flex items-end justify-between gap-2 overflow-x-auto">
            {SPACING.map((px) => (
              <div key={px} className="flex flex-col items-center gap-2">
                <div className="bg-bias-right/20" style={{ width: px, height: px }} />
                <span className="type-caption">{px}px</span>
              </div>
            ))}
          </div>
          <p className="mt-6 type-body-sm text-text-secondary">Consistent spacing scale based on 4px base unit</p>
        </Panel>

        <Panel title="Grid system" className="lg:col-span-4">
          <div className="flex gap-4">
            <div className="grid h-32 flex-1 grid-cols-12 gap-1.5">
              {Array.from({ length: 12 }, (_, i) => (
                <div key={i} className="bg-bias-right/15" />
              ))}
            </div>
            <dl className="grid content-between type-caption">
              {[["Container", "1280px"], ["Columns", "12"], ["Gutter", "24px"], ["Margin", "24px"]].map(([k, v]) => (
                <div key={k}>
                  <dt className="font-medium">{k}</dt>
                  <dd className="text-text-secondary">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
        </Panel>

        <Panel title="Shadows" className="lg:col-span-2">
          <ul className="flex flex-col gap-4">
            {SHADOWS.map((s) => (
              <li key={s.name} className="flex items-center gap-3">
                <div className={cn("size-10 shrink-0 rounded-md bg-bg-primary", s.className)} />
                <div className="min-w-0">
                  <p className="type-caption font-semibold uppercase">{s.name}</p>
                  <p className="type-caption break-words text-text-secondary">{s.value}</p>
                </div>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title="Border radius" className="lg:col-span-2">
          <ul className="flex flex-col gap-4">
            {RADII.map((r) => (
              <li key={r.name} className="flex items-center gap-3">
                <div className={cn("size-8 shrink-0 border border-border bg-bg-primary", r.className)} />
                <p className="type-caption font-semibold uppercase">{r.name}</p>
                <p className="ml-auto type-caption text-text-secondary">{r.value}</p>
              </li>
            ))}
          </ul>
        </Panel>
      </main>

      <footer className="bg-inverse text-white">
        <div className="container-page flex flex-col gap-4 py-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-6">
            <Logo variant="inverted" size="sm" />
            <p className="type-body-sm text-bias-center">Balanced news coverage,<br />powered by AI.</p>
          </div>
          <p className="type-body-sm text-text-disabled">Design System v1.0</p>
          <p className="type-body-sm">Stay consistent. Stay unbiased.</p>
        </div>
      </footer>
    </div>
  )
}
