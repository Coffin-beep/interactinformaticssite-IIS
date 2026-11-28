"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Award, BookOpenCheck, CalendarDays, Check, Clock3, Flame, Target, TriangleAlert } from "lucide-react";
import SpotlightCard from "@/components/reactbits/spotlight-card";
import { Button, buttonClassName } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { UserProgressView } from "@/lib/progress/service";

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(value));
}

interface HomeworkSummary {
  id: string;
  assignmentId: string;
  title: string;
  deadline: string;
  taskCount: number;
  completedCount: number;
  assignmentStatus: "ASSIGNED" | "IN_PROGRESS" | "COMPLETED";
}

export function DashboardClient() {
  const [data, setData] = useState<UserProgressView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [homeworks, setHomeworks] = useState<HomeworkSummary[]>([]);
  const [homeworkError, setHomeworkError] = useState<string | null>(null);
  const [homeworksLoading, setHomeworksLoading] = useState(true);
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

  useEffect(() => {
    const controller = new AbortController();
    setHomeworksLoading(true);
    fetch("/api/user/homework", { signal: controller.signal, headers: { Accept: "application/json" } })
      .then(async (response) => {
        const body: unknown = await response.json();
        if (!response.ok) {
          const message = body && typeof body === "object" && "error" in body ? String(body.error) : "Не удалось загрузить домашние задания.";
          throw new Error(message);
        }
        return body as { homeworks?: HomeworkSummary[] };
      })
      .then((result) => { setHomeworks(result.homeworks ?? []); setHomeworkError(null); })
      .catch((fetchError: unknown) => {
        if (fetchError instanceof Error && fetchError.name === "AbortError") return;
        setHomeworkError(fetchError instanceof Error ? fetchError.message : "Не удалось загрузить домашние задания.");
      })
      .finally(() => setHomeworksLoading(false));
    return () => controller.abort();
  }, []);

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
      {data.storageMode === "memory" && (
        <div role="status" className="mb-6 flex items-start gap-3 rounded-2xl border border-amber-200/15 bg-amber-200/[.045] p-4 text-sm text-amber-100/90">
          <CalendarDays aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-amber-200" />
          <p><strong className="font-semibold text-amber-100">Временное хранилище.</strong> Подключение к PostgreSQL недоступно, поэтому изменения этого сеанса могут не сохраниться.</p>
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
          <div className="rounded-3xl border border-white/[.08] bg-panel/70 p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[.16em] text-amber-200"><Clock3 aria-hidden="true" className="size-4" /> Мои домашние задания</div>
              <Link href="/homework" className="text-xs font-semibold text-cyan-200 hover:text-white">Все</Link>
            </div>
            {homeworksLoading ? (
              <p role="status" className="mt-4 text-sm text-slate-400">Загружаем домашние задания…</p>
            ) : homeworkError ? (
              <p role="alert" className="mt-4 text-sm text-amber-200">{homeworkError}</p>
            ) : homeworks.length ? (
              <ul className="mt-4 space-y-3">
                {homeworks.slice(0, 3).map((homework) => {
                  const daysLeft = Math.ceil((Date.parse(homework.deadline) - Date.now()) / 86_400_000);
                  const completed = homework.assignmentStatus === "COMPLETED";
                  const deadlineLabel = completed ? "Выполнено" : daysLeft < 0 ? "Просрочено" : daysLeft === 0 ? "Сдать сегодня" : daysLeft === 1 ? "Остался 1 день" : daysLeft <= 7 ? `Осталось ${daysLeft} дн.` : "Больше недели";
                  const deadlineClass = completed ? "text-emerald-200" : daysLeft < 0 ? "text-rose-200" : daysLeft <= 7 ? "text-amber-200" : "text-emerald-200";
                  return (
                    <li key={homework.assignmentId} className="rounded-2xl border border-white/[.06] bg-white/[.025] p-3">
                      <Link href={`/homework/${encodeURIComponent(homework.id)}`} className="block rounded-lg text-sm font-semibold text-slate-100 hover:text-cyan-100">{homework.title}</Link>
                      <div className="mt-2 flex items-center justify-between gap-2 text-xs text-slate-400">
                        <span>{homework.completedCount}/{homework.taskCount} заданий</span>
                        <span className={deadlineClass}>{deadlineLabel} · {formatDate(homework.deadline)}</span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="mt-4 rounded-2xl bg-white/[.025] p-4 text-center">
                <p className="text-sm text-slate-400">Назначений пока нет.</p>
                <Link href="/homework" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-cyan-200 hover:text-white">Открыть список <ArrowRight aria-hidden="true" className="size-4" /></Link>
              </div>
            )}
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
