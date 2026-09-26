import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { Slot } from "radix-ui"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-md border border-transparent text-sm leading-none font-medium whitespace-nowrap transition-colors outline-none select-none focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none aria-disabled:pointer-events-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        primary:
          "bg-primary text-primary-foreground hover:bg-primary-hover disabled:bg-bias-center disabled:text-text-disabled",
        secondary:
          "border-border bg-bg-primary text-text-primary hover:bg-surface disabled:border-bias-center disabled:bg-bias-center disabled:text-text-disabled",
        outline:
          "border-border bg-transparent text-text-primary hover:bg-bg-secondary disabled:text-text-disabled",
        text: "bg-transparent px-0 text-text-primary hover:text-bias-right disabled:text-text-disabled",
      },
      size: {
        sm: "h-8 px-4",
        md: "h-9 px-6",
        icon: "size-9",
      },
    },
    compoundVariants: [
      { variant: "text", size: ["sm", "md"], className: "px-0" },
    ],
    defaultVariants: {
      variant: "primary",
      size: "md",
    },
  }
)

type ButtonProps = React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }

function Button({
  className,
  variant = "primary",
  size = "md",
  asChild = false,
  ...props
}: ButtonProps) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
export type { ButtonProps }
