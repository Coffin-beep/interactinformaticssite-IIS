import Link from "next/link";
import { ArrowUpRight, BookOpenCheck, CalendarDays, ChartNoAxesColumnIncreasing } from "lucide-react";
import { ThemeSwitcher } from "@/components/layout/theme-switcher";
import { buttonClassName } from "@/components/ui/button";
import type { SiteTheme } from "@/lib/site-theme";
import { authOptions } from "@/lib/auth";
import { getServerSession } from "next-auth";

const links = [
  { href: "/tasks", label: "Задания", icon: BookOpenCheck },
  { href: "/homework", label: "Домашние", icon: CalendarDays },
  { href: "/dashboard", label: "Прогресс", icon: ChartNoAxesColumnIncreasing },
];

export async function SiteHeader({ theme }: { theme: SiteTheme }) {
  const session = await getServerSession(authOptions);
  const displayName = session?.user?.name?.trim() || session?.user?.email || "Аккаунт";

  return (
    <header className="sticky top-0 z-40 border-b border-white/[.07] bg-ink/75 shadow-[0_10px_35px_rgba(2,6,23,.12)] backdrop-blur-2xl">
      <div className="page-shell flex min-h-[4.5rem] items-center justify-between gap-3">
        <Link href="/" className="group flex min-w-0 items-center gap-3 rounded-xl" aria-label="ЕГЭ инфо — главная">
          <span className="relative grid size-10 shrink-0 place-items-center overflow-hidden rounded-2xl border border-cyan-100/15 bg-gradient-to-br from-violet-300/20 via-violet-300/10 to-cyan-300/[.08] text-sm font-black text-cyan-50 shadow-glow transition group-hover:border-cyan-100/30">
            <span aria-hidden="true" className="absolute -right-1 -top-1 size-5 rounded-full bg-cyan-200/20 blur-md" />
            <span className="relative">ЕГЭ</span>
          </span>
          <span className="hidden min-w-0 sm:block">
            <span className="block text-sm font-bold tracking-wide text-white">ИНФО / 27</span>
            <span className="block text-[10px] font-semibold uppercase tracking-[.19em] text-slate-400">тренажёр подготовки</span>
          </span>
        </Link>

        <nav aria-label="Основная навигация" className="flex items-center gap-0.5 sm:gap-2">
          {links.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className="inline-flex min-h-10 items-center gap-1 rounded-xl px-2 text-[11px] font-medium text-slate-300 transition hover:bg-white/[.06] hover:text-white sm:gap-2 sm:px-3 sm:text-sm"
            >
              <Icon aria-hidden="true" className="size-4 text-slate-400" />
              <span>{label}</span>
            </Link>
          ))}
          <ThemeSwitcher initialTheme={theme} />
          {session?.user?.id ? (
            <div className="ml-1 flex items-center gap-1 border-l border-white/[.1] pl-2 sm:gap-2 sm:pl-3">
              <span className="hidden max-w-32 truncate text-xs text-slate-400 lg:inline" title={displayName}>{displayName}</span>
              <Link href="/auth/signout" className={buttonClassName({ variant: "ghost", size: "sm" })}>Выйти</Link>
            </div>
          ) : (
            <div className="ml-1 flex items-center gap-1 border-l border-white/[.1] pl-2 sm:gap-2 sm:pl-3">
              <Link href="/auth/signin" className="inline-flex min-h-10 items-center rounded-xl px-2 text-xs font-semibold text-slate-200 hover:bg-white/[.06] sm:px-3 sm:text-sm">Войти</Link>
              <Link href="/auth/signup" className={buttonClassName({ size: "sm", className: "hidden sm:inline-flex" })}>Регистрация</Link>
            </div>
          )}
          <Link href="/tasks" className={buttonClassName({ size: "sm", className: "ml-1 hidden md:inline-flex" })}>
            К каталогу <ArrowUpRight aria-hidden="true" className="size-4" />
          </Link>
        </nav>
      </div>
    </header>
  );
}
