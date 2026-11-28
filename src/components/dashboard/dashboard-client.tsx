"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Award, BookOpenCheck, CalendarDays, Check, Clock3, Flame, Target, TriangleAlert } from "lucide-react";
import { SpotlightCard } from "@/components/reactbits/spotlight-card";
import { Button, buttonClassName } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { UserProgressView } from "@/lib/progress/service";

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(value));
}

export function DashboardClient() {
  const [data, setData] = useState<UserProgressView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/user/progress", { signal: controller.signal, headers: { Accept: "application/json" } })
      .then(async (response) => {
        const body: unknown = await response.json();
        if (!response.ok) {
          const message = body && typeof body === "object" && "error" in body ? String(body.error) : "Не удалось загрузить прогресс.";
          throw new Error(message);
        }
        return body as UserProgressView;
      })
      .then((result) => { setData(result); setError(null); })
      .catch((fetchError: unknown) => {
        if (fetchError instanceof Error && fetchError.name === "AbortError") return;
        setError(fetchError instanceof Error ? fetchError.message : "Не удалось загрузить прогресс.");
      });
    return () => controller.abort();
  }, [refreshKey]);

  if (error && !data) {
    return (
      <div role="alert" className="rounded-3xl border border-rose-300/15 bg-rose-300/[.04] px-6 py-12 text-center">
        <TriangleAlert aria-hidden="true" className="mx-auto size-8 text-rose-200" />
        <h2 className="mt-4 text-lg font-semibold">Не удалось загрузить прогресс</h2>
        <p className="mt-2 text-sm text-slate-400">{error}</p>
        <Button variant="secondary" className="mt-5" onClick={() => setRefreshKey((value) => value + 1)}>Повторить</Button>
      </div>
    );
  }

  if (!data) return <DashboardSkeleton />;

  const stats = [
    { label: "Решено заданий", value: data.completedTasks, note: `из ${data.totalTasks}`, icon: Check, color: "text-emerald-200 bg-emerald-200/[.08]" },
    { label: "Точность ответов", value: `${data.accuracy}%`, note: `${data.attemptCount} попыток`, icon: Target, color: "text-cyan-200 bg-cyan-200/[.08]" },
    { label: "Дней подряд", value: data.streakDays, note: data.streakDays ? "сохраняйте ритм" : "начните серию сегодня", icon: Flame, color: "text-amber-200 bg-amber-200/[.08]" },
  ];

  return (
    <div>
      {data.demoMode && (
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-violet-200/15 bg-violet-200/[.045] p-4 text-sm text-violet-100/90">
          <CalendarDays aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-violet-200" />
          <p><strong className="font-semibold text-violet-100">Анонимный режим.</strong> Вход не требуется, профиль привязан к этому браузеру. {data.storageMode === "memory" ? "Без PostgreSQL попытки хранятся только в памяти процесса и сбрасываются при перезапуске сервера." : "Прогресс сохраняется в PostgreSQL; очистка cookie создаст новый профиль."} Это прототип, не используйте его для хранения персональных данных.</p>
        </div>
      )}
      {error && <p role="status" className="mb-5 text-sm text-amber-200">Показаны последние доступные данные. {error}</p>}

      <div className="grid gap-4 sm:grid-cols-3">
        {stats.map(({ label, value, note, icon: Icon, color }) => (
          <SpotlightCard key={label} className="p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">{label}</span>
              <span className={`grid size-9 place-items-center rounded-xl ${color}`}><Icon aria-hidden="true" className="size-4" /></span>
            </div>
            <p className="mt-5 text-3xl font-bold tracking-tight text-white">{value}</p>
            <p className="mt-1 text-xs text-slate-400">{note}</p>
          </SpotlightCard>
        ))}
      </div>

      <div className="mt-7 grid gap-5 lg:grid-cols-[1.2fr_.8fr]">
        <section className="rounded-3xl border border-white/[.08] bg-panel/70 p-5 sm:p-7" aria-labelledby="topic-progress-heading">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[.16em] text-cyan-200">Навык за навыком</p>
              <h2 id="topic-progress-heading" className="mt-2 text-xl font-bold">Прогресс по темам</h2>
            </div>
            <Award aria-hidden="true" className="size-5 text-violet-200" />
          </div>
          {data.topicProgress.length ? (
            <ul className="mt-6 space-y-5">
              {data.topicProgress.map((item) => (
                <li key={item.topic}>
                  <div className="mb-2 flex items-center justify-between gap-3 text-xs">
                    <span className="font-medium text-slate-200">{item.topic}</span>
                    <span className="shrink-0 text-slate-400">{item.completed}/{item.total} · {item.percent}%</span>
                  </div>
                  <div role="progressbar" aria-label={`Прогресс по теме ${item.topic}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={item.percent} className="h-2 overflow-hidden rounded-full bg-white/[.07]">
                    <div className="h-full rounded-full bg-gradient-to-r from-violet-400 to-cyan-300 transition-[width] duration-500" style={{ width: `${item.percent}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-6 rounded-2xl border border-dashed border-white/[.1] p-6 text-center text-sm text-slate-400">Темы появятся после импорта заданий в базу.</div>
          )}
        </section>

        <section className="space-y-5">
          <div className="rounded-3xl border border-dashed border-white/[.12] bg-white/[.02] p-5 sm:p-6">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[.16em] text-amber-200"><Clock3 aria-hidden="true" className="size-4" /> Домашние задания</div>
            <h2 className="mt-3 text-lg font-bold text-white">Здесь будет ваш план</h2>
            <p className="mt-2 text-sm leading-6 text-slate-400">Когда учитель назначит работу, список и сроки появятся в этом блоке.</p>
            <p className="mt-4 inline-flex items-center gap-2 rounded-full border border-white/[.08] px-3 py-1.5 text-xs text-slate-400"><CalendarDays aria-hidden="true" className="size-3.5" /> Пока нет назначений</p>
          </div>

          <div className="rounded-3xl border border-white/[.08] bg-panel/70 p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-bold text-white">Последние попытки</h2>
              <BookOpenCheck aria-hidden="true" className="size-4 text-violet-200" />
            </div>
            {data.recentAttempts.length ? (
              <ul className="mt-4 divide-y divide-white/[.06]">
                {data.recentAttempts.map((attempt) => (
                  <li key={attempt.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <Link href={`/tasks/${encodeURIComponent(attempt.taskId)}`} className="min-w-0 rounded-lg text-sm font-semibold text-slate-200 transition hover:text-violet-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300">
                      <span className="block truncate">Задание {attempt.taskNumber}</span>
                      <span className="mt-1 block truncate text-xs font-normal text-slate-400">{attempt.topic ?? "Тема не указана"} · {formatDate(attempt.createdAt)}</span>
                    </Link>
                    <span className={`grid size-8 shrink-0 place-items-center rounded-full ${attempt.correct ? "bg-emerald-300/[.08] text-emerald-200" : "bg-rose-300/[.08] text-rose-200"}`} aria-label={attempt.correct ? "Ответ верный" : "Ответ неверный"}>
                      {attempt.correct ? <Check aria-hidden="true" className="size-4" /> : <TriangleAlert aria-hidden="true" className="size-4" />}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="mt-4 rounded-2xl bg-white/[.025] p-5 text-center">
                <p className="text-sm text-slate-400">Попытки пока не записаны.</p>
                <Link href="/tasks" className={buttonClassName({ size: "sm", className: "mt-4" })}>Перейти к практике <ArrowRight aria-hidden="true" className="size-4" /></Link>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div aria-label="Загрузка прогресса">
      <div className="grid gap-4 sm:grid-cols-3">{Array.from({ length: 3 }, (_, index) => <Skeleton key={index} className="h-36 rounded-3xl" />)}</div>
      <div className="mt-7 grid gap-5 lg:grid-cols-[1.2fr_.8fr]">
        <Skeleton className="h-80 rounded-3xl" />
        <div className="space-y-5"><Skeleton className="h-48 rounded-3xl" /><Skeleton className="h-60 rounded-3xl" /></div>
      </div>
    </div>
  );
}
