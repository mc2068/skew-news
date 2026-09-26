import { cn } from "@/lib/utils"

type LogoProps = {
  variant?: "default" | "inverted"
  size?: "sm" | "md" | "lg"
  className?: string
}

const sizeClassNames: Record<NonNullable<LogoProps["size"]>, { word: string; sub: string }> = {
  sm: { word: "text-[24px]", sub: "text-[9px] -mt-1" },
  md: { word: "text-[36px]", sub: "text-[13px] -mt-1.5" },
  lg: { word: "text-[64px]", sub: "text-[22px] -mt-3" },
}

function Logo({ variant = "default", size = "md", className }: LogoProps) {
  const sizes = sizeClassNames[size]
  const inverted = variant === "inverted"

  return (
    <span
      aria-label="biasly News"
      role="img"
      className={cn("inline-flex flex-col items-end leading-none select-none", className)}
    >
      <span
        aria-hidden
        className={cn(
          "font-bold tracking-[-0.04em]",
          sizes.word,
          inverted ? "text-white" : "text-text-primary"
        )}
      >
        biasly
      </span>
      <span
        aria-hidden
        className={cn(
          "pr-[0.35em] font-medium tracking-[-0.01em]",
          sizes.sub,
          inverted ? "text-bias-center" : "text-text-secondary"
        )}
      >
        News
      </span>
    </span>
  )
}

export { Logo }
export type { LogoProps }
