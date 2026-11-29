import Link from "next/link";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import {
  ArrowDownRight,
  ArrowRight,
  BookOpenCheck,
  BrainCircuit,
  CheckCheck,
  CircleHelp,
  Sparkles,
} from "lucide-react";
import BlurText from "@/components/reactbits/blur-text";
import { SoftAurora } from "@/components/reactbits/soft-aurora";
import { Reveal } from "@/components/motion/reveal";
import SpotlightCard from "@/components/reactbits/spotlight-card";
import { DifficultyBadge } from "@/components/tasks/difficulty-badge";
import { TaskStatement } from "@/components/tasks/task-statement";
import { buttonClassName } from "@/components/ui/button";
import { parseSiteTheme } from "@/lib/site-theme";
import { getHomeStats, listTasks } from "@/lib/tasks/service";
import type { PublicTask } from "@/lib/tasks/types";

export const dynamic = "force-dynamic";

const benefitCards = [
  {
    icon: BookOpenCheck,
    title: "Практика по делу",
    text: "Ищите задания по номеру, теме и сложности — и сразу переходите к решению.",
    number: "01",
    accent: "text-cyan-200 bg-cyan-200/[.08] border-cyan-200/15",
  },
  {
    icon: BrainCircuit,
    title: "Понимание вместо угадывания",
    text: "Сначала попробуйте сами, затем откройте разбор и проверьте ход мысли.",
    number: "02",
    accent: "text-violet-200 bg-violet-200/[.08] border-violet-200/15",
  },
  {
    icon: CheckCheck,
    title: "Видимый прогресс",
    text: "Кабинет собирает историю попыток и показывает, какие темы уже даются увереннее.",
    number: "03",
    accent: "text-emerald-200 bg-emerald-200/[.08] border-emerald-200/15",
  },
];

export default async function HomePage() {
  const [stats, featuredPage, cookieStore] = await Promise.all([
    getHomeStats(),
    listTasks({ page: 1, limit: 1 }),
    cookies(),
  ]);
  const initialTheme = parseSiteTheme(cookieStore.get("site-theme")?.value);
  const featuredTask = featuredPage.tasks[0] ?? null;

  return (
    <main id="main-content">
      <section className="relative isolate overflow-hidden border-b border-white/[.06]">
        <SoftAurora initialTheme={initialTheme} />
        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(105deg,rgba(8,11,22,0.44),transparent_62%,rgba(8,11,22,0.24))]" />

        <div className="page-shell relative z-10 pb-10 pt-12 sm:pb-14 sm:pt-16 lg:pb-14 lg:pt-20">
          <div className="grid items-center gap-12 lg:grid-cols-[1.02fr_.98fr] lg:gap-14">
            <Reveal className="max-w-2xl">
              <p className="mb-6 inline-flex items-center gap-2.5 rounded-full border border-cyan-100/15 bg-slate-950/35 px-4 py-2 text-[11px] font-bold uppercase tracking-[.18em] text-cyan-100 shadow-glow backdrop-blur-md sm:text-xs">
                <span aria-hidden="true" className="relative flex size-2">
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-cyan-300 opacity-50 motion-reduce:animate-none" />
                  <span className="relative inline-flex size-2 rounded-full bg-cyan-200" />
                </span>
                Тренажёр ЕГЭ · Информатика
              </p>

              <h1 className="max-w-[14ch] text-balance text-4xl font-bold leading-[1.04] tracking-[-.05em] text-white sm:text-6xl lg:text-[4.5rem]">
                <span className="block">Готовься к</span>
                <span className="block">ЕГЭ по</span>
                <span className="mt-1 block text-cyan-100">
                  <BlurText
                    text="информатике"
                    delay={230}
                    stepDuration={0.42}
                    effect="focus"
                    blur={12}
                    distance={22}
                    className="text-cyan-100"
                  />
                </span>
              </h1>

              <p className="mt-6 max-w-xl text-pretty text-base leading-7 text-slate-300 sm:text-lg sm:leading-8">
                Тренируйтесь шаг за шагом: решайте задания, проверяйте ответы и разбирайтесь в логике решения — без перегруза.
              </p>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Link href="/tasks" className={buttonClassName({ size: "lg", className: "group w-full sm:w-auto" })}>
                  Начать тренировку
                  <ArrowRight aria-hidden="true" className="size-4 transition-transform group-hover:translate-x-1" />
                </Link>
                <Link href="#how-it-works" className={buttonClassName({ variant: "secondary", size: "lg", className: "w-full sm:w-auto" })}>
                  Как это работает
                  <ArrowDownRight aria-hidden="true" className="size-4 text-cyan-100" />
                </Link>
              </div>

              <div className="mt-7 flex flex-wrap gap-x-5 gap-y-2 text-xs font-medium text-slate-300">
                <FeatureCheck>Проверка ответа</FeatureCheck>
                <FeatureCheck>Подробные разборы</FeatureCheck>
                <FeatureCheck>Фильтры по темам</FeatureCheck>
              </div>
            </Reveal>

            <Reveal delay={0.14} className="relative mx-auto w-full max-w-xl lg:ml-auto">
              <div aria-hidden="true" className="absolute -inset-4 rounded-[2.25rem] bg-gradient-to-br from-violet-400/15 via-cyan-300/[.08] to-fuchsia-400/10 blur-2xl" />
              <FeaturedTaskCard task={featuredTask} />
            </Reveal>
          </div>

          <Reveal delay={0.2} className="mt-12 grid gap-3 border-t border-white/[.09] pt-5 sm:mt-16 sm:grid-cols-3 sm:gap-4 sm:pt-6">
            <StatCard value={stats.taskCount.toLocaleString("ru-RU")} label="заданий в каталоге" icon={<BookOpenCheck aria-hidden="true" className="size-4" />} color="text-cyan-100 bg-cyan-200/[.08]" />
            <StatCard value={stats.topicCount.toLocaleString("ru-RU")} label="тем для практики" icon={<BrainCircuit aria-hidden="true" className="size-4" />} color="text-violet-100 bg-violet-200/[.08]" />
            <StatCard value={stats.taskTypeCount.toLocaleString("ru-RU")} label="типов заданий" icon={<Sparkles aria-hidden="true" className="size-4" />} color="text-emerald-100 bg-emerald-200/[.08]" />
          </Reveal>

          {stats.demoTaskCount > 0 && (
            <p role="status" className="mx-auto mt-3 max-w-3xl text-center text-xs leading-5 text-amber-100/80">
              {stats.source === "fixture"
                ? `Сейчас показан синтетический демонстрационный набор из ${stats.demoTaskCount} заданий scraper JSON. Подключите PostgreSQL, чтобы использовать данные из базы.`
                : `В каталоге есть ${stats.demoTaskCount} синтетических демо-заданий; они не являются официальным банком ЕГЭ.`}
            </p>
          )}
        </div>
      </section>

      <section id="how-it-works" className="page-shell scroll-mt-24 py-16 sm:py-24">
        <Reveal className="mb-8 flex flex-col gap-4 sm:mb-10 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[.2em] text-cyan-200">Простой рабочий ритм</p>
            <h2 className="mt-3 max-w-2xl text-balance text-2xl font-bold tracking-[-.03em] text-white sm:text-3xl">
              Три шага от условия к пониманию
            </h2>
          </div>
          <Link href="/tasks" className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-violet-200 transition hover:text-white">
            Открыть каталог <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </Reveal>

        <div className="grid gap-4 md:grid-cols-3">
          {benefitCards.map(({ icon: Icon, title, text, number, accent }, index) => (
            <Reveal key={number} delay={index * 0.07}>
              <SpotlightCard
                className="group h-full rounded-[1.65rem] border border-white/[.08] p-5 sm:p-7"
                spotlightColor={index === 1 ? "#a78bfa" : "#67e8f9"}
                intensity={0.18}
                borderGlow={0.45}
                proximity={58}
                theme="dark"
              >
                <div className="relative z-10 flex items-start justify-between">
                  <span className={`grid size-11 place-items-center rounded-2xl border ${accent}`}>
                    <Icon aria-hidden="true" className="size-5" />
                  </span>
                  <span aria-hidden="true" className="font-mono text-xs font-semibold tracking-[.18em] text-slate-500">/{number}</span>
                </div>
                <h3 className="relative z-10 mt-7 text-lg font-semibold tracking-tight text-white">{title}</h3>
                <p className="relative z-10 mt-2 text-sm leading-6 text-slate-300">{text}</p>
              </SpotlightCard>
            </Reveal>
          ))}
        </div>

        <Reveal delay={0.12} className="mt-8 flex flex-col items-start justify-between gap-4 rounded-[1.7rem] border border-white/[.08] bg-gradient-to-r from-panel/90 via-panel/55 to-violet-950/20 p-5 sm:flex-row sm:items-center sm:p-7">
          <div className="flex items-start gap-4">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl border border-violet-200/15 bg-violet-300/[.08] text-violet-100">
              <CircleHelp aria-hidden="true" className="size-5" />
            </span>
            <div>
              <h3 className="font-semibold text-white">Начать можно прямо сейчас</h3>
              <p className="mt-1 text-sm leading-6 text-slate-400">Выберите задачу, попробуйте решить её самостоятельно, а затем откройте разбор.</p>
            </div>
          </div>
          <Link href="/tasks" className={buttonClassName({ size: "md", className: "group w-full sm:w-auto" })}>
            К заданиям <ArrowRight aria-hidden="true" className="size-4 transition-transform group-hover:translate-x-1" />
          </Link>
        </Reveal>
      </section>
    </main>
  );
}

function FeatureCheck({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2">
      <CheckCheck aria-hidden="true" className="size-3.5 text-emerald-200" />
      {children}
    </span>
  );
}

function FeaturedTaskCard({ task }: { task: PublicTask | null }) {
  return (
    <SpotlightCard
      className="group relative rounded-[1.85rem] border border-white/10 p-0"
      spotlightColor="#67e8f9"
      spotlightSize={320}
      intensity={0.2}
      softness={0.72}
      borderGlow={0.7}
      proximity={72}
      flare
      grain={0.08}
      theme="dark"
    >
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-white/[.08] px-5 py-4 sm:px-7">
        <div className="flex items-center gap-3">
          <span className="grid size-9 place-items-center rounded-xl border border-cyan-200/15 bg-cyan-200/[.08] text-cyan-100">
            <BookOpenCheck aria-hidden="true" className="size-4" />
          </span>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[.18em] text-slate-400">Живая практика</p>
            <p className="mt-0.5 text-xs font-semibold text-white">Пример задания</p>
          </div>
        </div>
        <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200/15 bg-emerald-200/[.06] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[.12em] text-emerald-100">
          <span aria-hidden="true" className="size-1.5 rounded-full bg-emerald-300" />
          Готово к решению
        </span>
      </div>

      {task ? (
        <div className="relative z-10 p-5 sm:p-7">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-violet-200/15 bg-violet-300/[.08] px-3 py-1.5 text-xs font-bold text-violet-100">
              Задание {task.taskNumber}
            </span>
            <DifficultyBadge difficulty={task.difficulty} />
            {task.topic && <span className="rounded-full border border-cyan-100/10 bg-cyan-100/[.05] px-3 py-1.5 text-xs font-medium text-cyan-100">{task.topic}</span>}
            {task.isOriginal && <span className="rounded-full border border-cyan-200/15 bg-cyan-200/[.06] px-2.5 py-1.5 text-[11px] font-semibold text-cyan-100">Авторское</span>}
            {task.isDemo && <span className="rounded-full border border-amber-200/15 bg-amber-200/[.06] px-2.5 py-1.5 text-[11px] font-semibold text-amber-100">Демо</span>}
          </div>

          <h2 className="mt-6 text-xs font-bold uppercase tracking-[.17em] text-slate-400">Условие</h2>
          <TaskStatement condition={task.condition} preview className="mt-3 max-h-[7.5rem] min-h-[7.5rem] overflow-hidden text-sm leading-6 text-slate-200 sm:text-base sm:leading-7" />

          <div className="mt-6 flex flex-col gap-3 border-t border-white/[.08] pt-5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs leading-5 text-slate-400">Попробуйте решить, прежде чем смотреть разбор.</p>
            <Link
              href={`/tasks/${encodeURIComponent(task.id)}`}
              className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-cyan-100/15 bg-cyan-100/[.06] px-4 text-sm font-semibold text-cyan-50 transition hover:border-cyan-100/30 hover:bg-cyan-100/[.1]"
            >
              Открыть задачу <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </div>
        </div>
      ) : (
        <div className="relative z-10 p-7">
          <p className="text-sm leading-6 text-slate-300">В каталоге пока нет доступных заданий.</p>
          <Link href="/tasks" className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-cyan-100">
            Перейти в каталог <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </div>
      )}
    </SpotlightCard>
  );
}

function StatCard({ value, label, icon, color }: { value: string; label: string; icon: ReactNode; color: string }) {
  return (
    <div className="flex items-center gap-3.5 rounded-2xl border border-white/[.07] bg-slate-950/20 px-4 py-3 backdrop-blur-md sm:px-5 sm:py-4">
      <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${color}`}>{icon}</span>
      <span>
        <span className="block text-xl font-bold tracking-tight text-white sm:text-2xl">{value}</span>
        <span className="block text-xs text-slate-400">{label}</span>
      </span>
    </div>
  );
}
