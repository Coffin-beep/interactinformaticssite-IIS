import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export type ButtonVariant = "primary" | "secondary" | "ghost";
export type ButtonSize = "sm" | "md" | "lg";

export function buttonClassName({
  variant = "primary",
  size = "md",
  className,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
} = {}) {
  return cn(
    "inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 focus-visible:ring-offset-2 focus-visible:ring-offset-ink disabled:pointer-events-none disabled:opacity-50",
    variant === "primary" && "bg-gradient-to-r from-cyan-200 via-cyan-100 to-violet-200 text-slate-950 shadow-[0_10px_34px_rgba(103,232,249,.13)] hover:brightness-110",
    variant === "secondary" && "border border-white/15 bg-slate-950/35 text-white backdrop-blur-md hover:border-cyan-100/30 hover:bg-cyan-100/[.06]",
    variant === "ghost" && "text-slate-300 hover:bg-white/[.06] hover:text-white",
    size === "sm" && "min-h-10 px-3.5 text-sm",
    size === "md" && "min-h-11 px-5 text-sm sm:text-base",
    size === "lg" && "min-h-12 px-6 text-base",
    className,
  );
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export function Button({ variant, size, className, ...props }: ButtonProps) {
  return <button className={buttonClassName({ variant, size, className })} {...props} />;
}
