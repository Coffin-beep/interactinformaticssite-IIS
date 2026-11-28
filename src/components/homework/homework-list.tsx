"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, CalendarClock, CalendarDays, CircleCheck, LoaderCircle, Plus, TriangleAlert } from "lucide-react";
import { buttonClassName } from "@/components/ui/button";
import type { UserRole } from "@prisma/client";

interface StudentHomework {
  id: string;
  assignmentId: string;
  title: string;
  description: string | null;
  deadline: string;
  assignmentStatus: "ASSIGNED" | "IN_PROGRESS" | "COMPLETED";
  completedAt: string | null;
  taskCount: number;
  completedCount: number;
  progressPercent: number;
}

interface CreatedHomework {
  id: string;
  title: string;
  description: string | null;
  deadline: string;
  status: string;
  createdAt: string;
  taskCount: number;
  assignmentCount: number;
  completedAssignments: number;
}

type HomeworkCard = (StudentHomework & { kind: "student" }) | (CreatedHomework & { kind: "teacher" });

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Дата не указана";
  return new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(date);
}

function deadlineStyle(deadline: string, completed: boolean) {
  const remaining = Date.parse(deadline) - Date.now();
  if (completed) return { label: "Завершено", color: "border-emerald-200/20 bg-emerald-200/[.06] text-emerald-100" };
  if (!Number.isFinite(remaining) || remaining < 0) return { label: "Срок истёк", color: "border-rose-200/20 bg-rose-200/[.06] text-rose-100" };
  if (remaining <= 3 * 86_400_000) return { label: "Скоро дедлайн", color: "border-amber-200/20 bg-amber-200/[.06] text-amber-100" };
  return { label: "В сроке", color: "border-cyan-200/20 bg-cyan-200/[.06] text-cyan-100" };
}

export function HomeworkList({ role }: { role: UserRole }) {
  const isStaff = role === "TEACHER" || role === "ADMIN";
  const [items, setItems] = useState<HomeworkCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const endpoint = isStaff ? "/api/homework" : "/api/user/homework";
    setLoading(true);
    fetch(endpoint, { signal: controller.signal, headers: { Accept: "application/json" }, cache: "no-store" })
      .then(async (response) => {
        const body: unknown = await response.json().catch(() => null);
        if (!response.ok) {
          const message = body && typeof body === "object" && "error" in body ? String(body.error) : "Не удалось загрузить список.";
          throw new Error(message);
        }
        return body as { homeworks?: Array<StudentHomework | CreatedHomework> };
      })
      .then((result) => {
        setItems((result.homeworks ?? []).map((item) => ({ ...item, kind: isStaff ? "teacher" : "student" }) as HomeworkCard));
        setError(null);
      })
      .catch((fetchError: unknown) => {
        if (fetchError instanceof Error && fetchError.name === "AbortError") return;
        setError(fetchError instanceof Error ? fetchError.message : "Не удалось загрузить список.");
      })
      .finally(() => setLoading(false));

    return () => controller.abort();
  }, [isStaff, refreshKey]);

  return (
    <section aria-labelledby="homework-list-title" className="page-shell pb-16 pt-10 sm:pb-24 sm:pt-14">
      <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[.18em] text-cyan-200"><CalendarDays aria-hidden="true" className="size-4" /> Учебный план</p>
          <h1 id="homework-list-title" className="mt-3 text-3xl font-bold tracking-tight text-white sm:text-4xl">{isStaff ? "Домашние задания" : "Мои домашние задания"}</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">{isStaff ? "Создавайте наборы заданий и назначайте их ученикам." : "Сроки, задания и прогресс по вашим назначениям."}</p>
        </div>
        {isStaff && <Link href="/homework/create" className={buttonClassName({ size: "md" })}><Plus aria-hidden="true" className="size-4" /> Создать задание</Link>}
      </header>

      {loading ? (
        <div role="status" className="grid min-h-48 place-items-center rounded-3xl border border-white/[.08] bg-panel/60 text-sm text-slate-400"><span className="inline-flex items-center gap-2"><LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> Загружаем список…</span></div>
      ) : error ? (
        <div role="alert" className="rounded-3xl border border-rose-200/15 bg-rose-200/[.035] p-6 text-center">
          <TriangleAlert aria-hidden="true" className="mx-auto size-6 text-rose-200" />
          <p className="mt-3 text-sm text-rose-100">{error}</p>
          <button type="button" onClick={() => setRefreshKey((key) => key + 1)} className="mt-4 rounded-xl px-4 py-2 text-sm font-semibold text-cyan-100 hover:bg-white/[.06]">Попробовать снова</button>
        </div>
      ) : items.length ? (
        <ul className="grid gap-4 lg:grid-cols-2">
          {items.map((item) => {
            const student = item.kind === "student";
            const deadline = deadlineStyle(item.deadline, student && item.assignmentStatus === "COMPLETED");
            const taskCount = item.taskCount;
            return (
              <li key={student ? item.assignmentId : item.id}>
                <article className="h-full rounded-3xl border border-white/[.08] bg-panel/70 p-5 transition hover:border-white/[.14] sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-bold uppercase tracking-[.15em] text-violet-200">{student ? "Назначено вам" : item.status === "DRAFT" ? "Черновик" : "Создано вами"}</p>
                      <h2 className="mt-2 text-lg font-bold text-white">{item.title}</h2>
                    </div>
                    <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold ${student ? deadline.color : "border-white/[.1] bg-white/[.035] text-slate-300"}`}>
                      {student && item.assignmentStatus === "COMPLETED" ? <CircleCheck aria-hidden="true" className="size-3.5" /> : <CalendarClock aria-hidden="true" className="size-3.5" />}
                      {student ? deadline.label : formatDate(item.deadline)}
                    </span>
                  </div>
                  {item.description && <p className="mt-3 line-clamp-2 text-sm leading-6 text-slate-400">{item.description}</p>}
                  <div className="mt-5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                    <span>{taskCount} {taskCount === 1 ? "задание" : "заданий"}</span>
                    {student ? <span>{item.completedCount}/{item.taskCount} выполнено</span> : <span>{item.completedAssignments}/{item.assignmentCount} учеников завершили</span>}
                  </div>
                  {student && (
                    <div role="progressbar" aria-label={`Выполнено заданий: ${item.completedCount} из ${item.taskCount}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={item.progressPercent} className="mt-2 h-2 overflow-hidden rounded-full bg-white/[.07]">
                      <div className="h-full rounded-full bg-gradient-to-r from-violet-400 to-cyan-300" style={{ width: `${item.progressPercent}%` }} />
                    </div>
                  )}
                  <Link href={`/homework/${encodeURIComponent(item.id)}`} className="mt-5 inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/[.09] px-4 text-sm font-semibold text-cyan-100 hover:border-cyan-100/25 hover:bg-cyan-100/[.04]">
                    {student ? "Открыть назначение" : "Открыть детали"} <ArrowRight aria-hidden="true" className="size-4" />
                  </Link>
                </article>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="rounded-3xl border border-dashed border-white/[.12] bg-white/[.02] px-5 py-12 text-center">
          <CalendarDays aria-hidden="true" className="mx-auto size-8 text-slate-500" />
          <h2 className="mt-4 text-lg font-semibold text-white">{isStaff ? "Пока нет домашних заданий" : "Назначений пока нет"}</h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-400">{isStaff ? "Соберите набор заданий и выберите учеников — сроки и прогресс появятся здесь." : "Когда учитель назначит работу, она появится в этом списке."}</p>
          {isStaff && <Link href="/homework/create" className={buttonClassName({ size: "md", className: "mt-5" })}><Plus aria-hidden="true" className="size-4" /> Создать первое задание</Link>}
        </div>
      )}
    </section>
  );
}
