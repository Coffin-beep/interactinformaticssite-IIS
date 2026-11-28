import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, BookOpenCheck, BrainCircuit, CheckCheck, Sparkles } from "lucide-react";
import { BlurText } from "@/components/reactbits/blur-text";
import { SoftAurora } from "@/components/reactbits/soft-aurora";
import { Reveal } from "@/components/motion/reveal";
import { SpotlightCard } from "@/components/reactbits/spotlight-card";
import { buttonClassName } from "@/components/ui/button";
import { getHomeStats } from "@/lib/tasks/service";

export const dynamic = "force-dynamic";

const benefitCards = [
  {
    icon: BookOpenCheck,
    title: "Тренируйтесь по типам",
    text: "Фильтруйте каталог по номеру задания, теме и сложности.",
    number: "01",
  },
  {
    icon: BrainCircuit,
    title: "Разбирайтесь в логике",
    text: "Пошаговые объяснения помогают понять метод, а не угадать ответ.",
    number: "02",
  },
  {
    icon: CheckCheck,
    title: "Отслеживайте прогресс",
    text: "История попыток показывает, что уже получается, а что стоит повторить.",
    number: "03",
  },
];

export default async function HomePage() {
  const stats = await getHomeStats();

  return (
    <main id="main-content">
      <section className="relative isolate overflow-hidden border-b border-white/[.06]">
        <SoftAurora />
        <div className="page-shell relative z-10 pb-20 pt-14 sm:pb-28 sm:pt-24 lg:pb-32 lg:pt-28">
          <Reveal className="mx-auto max-w-4xl text-center">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-violet-200/20 bg-violet-300/[.08] px-3.5 py-2 text-xs font-semibold text-violet-100 shadow-glow">
              <Sparkles aria-hidden="true" className="size-4" />
              Подготовка без хаоса — по одному шагу за раз
            </div>
            <h1 className="mx-auto max-w-4xl text-balance text-4xl font-bold leading-[1.08] tracking-[-.04em] text-white sm:text-6xl lg:text-7xl">
              <BlurText text="Подготовка к ЕГЭ по информатике" />
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-pretty text-base leading-7 text-slate-300 sm:text-lg sm:leading-8">
              Интерактивные задания с подробными разборами. Практикуйтесь в своём темпе и превращайте сложные темы в понятные алгоритмы.
            </p>
            <div className="mt-9 flex flex-col justify-center gap-3 sm:flex-row">
              <Link href="/tasks" className={buttonClassName({ size: "lg", className: "group" })}>
                Начать подготовку <ArrowRight aria-hidden="true" className="size-4 transition-transform group-hover:translate-x-1" />
              </Link>
              <Link href="/tasks" className={buttonClassName({ variant: "secondary", size: "lg" })}>
                Каталог заданий
              </Link>
            </div>
            <p className="mt-4 text-xs text-slate-400">Без регистрации для демонстрационного режима</p>
          </Reveal>

          <Reveal delay={0.12} className="mx-auto mt-14 grid max-w-4xl grid-cols-1 gap-3 sm:mt-20 sm:grid-cols-3 sm:gap-4">
            <StatCard value={stats.taskCount.toLocaleString("ru-RU")} label="заданий в каталоге" icon={<BookOpenCheck aria-hidden="true" className="size-4" />} />
            <StatCard value={stats.topicCount.toLocaleString("ru-RU")} label="направлений и тем" icon={<BrainCircuit aria-hidden="true" className="size-4" />} />
            <StatCard value={stats.taskTypeCount.toLocaleString("ru-RU")} label="типов заданий ЕГЭ" icon={<Sparkles aria-hidden="true" className="size-4" />} />
          </Reveal>
          {stats.demoTaskCount > 0 && (
            <p role="status" className="mx-auto mt-4 max-w-3xl text-center text-xs leading-5 text-amber-100/80">
              {stats.source === "fixture"
                ? `Статистика и каталог сейчас используют синтетический демонстрационный набор из ${stats.demoTaskCount} заданий scraper JSON; подключите PostgreSQL для данных из базы.`
                : `В каталоге есть ${stats.demoTaskCount} синтетических демо-заданий; они не являются официальным банком ЕГЭ.`}
            </p>
          )}
        </div>
      </section>

      <section className="page-shell py-16 sm:py-24">
        <Reveal className="mb-8 flex flex-col gap-4 sm:mb-10 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[.2em] text-cyan-200">Учитесь с опорой на практику</p>
            <h2 className="mt-3 text-2xl font-bold tracking-tight text-white sm:text-3xl">Подготовка, которая складывается в систему</h2>
          </div>
          <Link href="/tasks" className="inline-flex items-center gap-2 text-sm font-semibold text-violet-200 transition hover:text-white">
            Открыть задания <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </Reveal>
        <div className="grid gap-4 md:grid-cols-3">
          {benefitCards.map(({ icon: Icon, title, text, number }, index) => (
            <Reveal key={number} delay={index * 0.07}>
              <SpotlightCard className="h-full p-6 sm:p-7">
                <div className="flex items-start justify-between">
                  <span className="grid size-11 place-items-center rounded-2xl border border-violet-200/15 bg-violet-300/[.08] text-violet-100">
                    <Icon aria-hidden="true" className="size-5" />
                  </span>
                  <span aria-hidden="true" className="text-xs font-bold tracking-[.18em] text-slate-600">{number}</span>
                </div>
                <h3 className="mt-7 text-lg font-semibold text-white">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-400">{text}</p>
              </SpotlightCard>
            </Reveal>
          ))}
        </div>
      </section>
    </main>
  );
}

function StatCard({ value, label, icon }: { value: string; label: string; icon: ReactNode }) {
  return (
    <SpotlightCard className="flex items-center gap-4 rounded-2xl px-5 py-4 text-left">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/[.06] text-cyan-200">{icon}</span>
      <span>
        <span className="block text-2xl font-bold tracking-tight text-white">{value}</span>
        <span className="block text-xs text-slate-400">{label}</span>
      </span>
    </SpotlightCard>
  );
}
