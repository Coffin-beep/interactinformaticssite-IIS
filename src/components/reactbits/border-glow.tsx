import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export type BorderGlowVariant = "neutral" | "success" | "error";

interface BorderGlowProps extends HTMLAttributes<HTMLDivElement> {
  variant?: BorderGlowVariant;
  children: React.ReactNode;
}

export function BorderGlow({ variant = "neutral", className, children, ...props }: BorderGlowProps) {
  return (
    <div
      {...props}
      className={cn("border-glow rounded-2xl p-5", variant !== "neutral" && `border-glow--${variant}`, className)}
    >
      {children}
    </div>
  );
}
