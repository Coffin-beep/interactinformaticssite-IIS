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
    "inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-ink disabled:cursor-not-allowed",
    variant === "primary" && "site-primary-button bg-gradient-to-r from-cyan-700 via-blue-700 to-violet-700 text-white shadow-[0_10px_34px_rgba(59,130,246,.24)] hover:brightness-105 active:brightness-95 disabled:from-cyan-800 disabled:via-blue-800 disabled:to-violet-800 disabled:shadow-none disabled:hover:brightness-100",
    variant === "secondary" && "border border-white/15 bg-slate-950/35 text-white backdrop-blur-md hover:border-cyan-100/30 hover:bg-cyan-100/[.06] disabled:border-white/10 disabled:bg-slate-950/35 disabled:text-slate-300 disabled:hover:border-white/10 disabled:hover:bg-slate-950/35 disabled:hover:text-slate-300",
    variant === "ghost" && "text-slate-300 hover:bg-white/[.06] hover:text-white disabled:text-slate-400 disabled:hover:bg-transparent disabled:hover:text-slate-400",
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
