import Link from "next/link";
import { ArrowUpRight, BookOpenCheck, ChartNoAxesColumnIncreasing } from "lucide-react";
import { buttonClassName } from "@/components/ui/button";

const links = [
  { href: "/tasks", label: "Задания", icon: BookOpenCheck },
  { href: "/dashboard", label: "Мой прогресс", icon: ChartNoAxesColumnIncreasing },
];

export function SiteHeader() {
  return (
    <header className="relative z-20 border-b border-white/[.08] bg-ink/70 backdrop-blur-xl">
      <div className="page-shell flex min-h-[4.5rem] items-center justify-between gap-3">
        <Link href="/" className="group flex min-w-0 items-center gap-3 rounded-xl" aria-label="ЕГЭ инфо — главная">
          <span className="grid size-10 shrink-0 place-items-center rounded-2xl border border-violet-200/20 bg-violet-300/10 text-sm font-black text-violet-100 shadow-glow">
            ЕГЭ
          </span>
          <span className="hidden min-w-0 sm:block">
            <span className="block text-sm font-bold tracking-wide text-white">ИНФО / 27</span>
            <span className="block text-[10px] font-semibold uppercase tracking-[.19em] text-slate-400">тренажёр подготовки</span>
          </span>
        </Link>

        <nav aria-label="Основная навигация" className="flex items-center gap-1 sm:gap-2">
          {links.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl px-3 text-xs font-medium text-slate-300 transition hover:bg-white/[.06] hover:text-white sm:px-4 sm:text-sm"
            >
              <Icon aria-hidden="true" className="size-4 text-slate-400" />
              <span>{label}</span>
            </Link>
          ))}
          <Link href="/tasks" className={buttonClassName({ size: "sm", className: "ml-1 hidden sm:inline-flex" })}>
            К каталогу <ArrowUpRight aria-hidden="true" className="size-4" />
          </Link>
        </nav>
      </div>
    </header>
  );
}
