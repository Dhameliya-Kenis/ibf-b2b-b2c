import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-sm px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider",
  {
    variants: {
      variant: {
        default: "bg-[#1A1A1A] text-[#FAF9F6]",
        forest: "bg-[#2B4C3F]/12 text-[#2B4C3F] border border-[#2B4C3F]/25",
        terracotta:
          "bg-[#C85A32]/12 text-[#C85A32] border border-[#C85A32]/25",
        stone: "bg-[#F3F1EA] text-[#5C6460] border border-[#E2E0D8]",
        outline: "border border-[#E2E0D8] text-[#1A1A1A]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}
