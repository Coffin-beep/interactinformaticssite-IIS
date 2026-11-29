"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, CalendarClock, Check, CheckCircle2, Circle, CircleAlert, LoaderCircle, Plus, TriangleAlert } from "lucide-react";
import { Button, buttonClassName } from "@/components/ui/button";
import { TaskStatement } from "@/components/tasks/task-statement";
import type { Difficulty } from "@/lib/tasks/types";

type TaskProgressStatus = "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED" | "INCORRECT";
type AssignmentStatus = "ASSIGNED" | "IN_PROGRESS" | "COMPLETED";

interface HomeworkTaskView {
  id: string;
  taskNumber: number;
  condition: string;
  difficulty: Difficulty;
  topic: string | null;
  position: number;
  status: TaskProgressStatus;
  attemptCount: number;
  completedAt: string | null;
}

interface StudentViewer {
  type: "student";
  assignmentId: string;
  status: AssignmentStatus;
  assignedAt: string | null;
  completedAt: string | null;
}

interface TeacherViewer {
  type: "teacher";
  assignments: Array<{
    id: string;
    userId: string;
    studentName: string;
    studentEmail: string | null;
    status: AssignmentStatus;
    assignedAt: string | null;
    completedAt: string | null;
    taskCount: number;
    completedCount: number;
  }>;
}

interface HomeworkDetail {
  id: string;
  title: string;
  description: string | null;
  deadline: string;
  createdAt: string;
  taskCount: number;
  completedCount: number;
  progressPercent: number;
  tasks: HomeworkTaskView[];
  viewer: StudentViewer | TeacherViewer;
}

interface Candidate {
  id: string;
  name: string | null;
  email: string | null;
}

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Дата не указана";
  return new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(date);
}

function deadlineState(deadline: string, completedAt: string | null) {
  const due = Date.parse(deadline);
  const now = Date.now();
  if (completedAt) {
    const late = Number.isFinite(due) && Date.parse(completedAt) > due;
    return { label: late ? "Сдано с опозданием" : "Сдано вовремя", color: "border-emerald-200/20 bg-emerald-200/[.06] text-emerald-100", expired: false };
  }
  if (!Number.isFinite(due) || due < now) return { label: "Дедлайн истёк", color: "border-rose-200/20 bg-rose-200/[.06] text-rose-100", expired: true };
  if (due - now <= 3 * 86_400_000) return { label: "Скоро дедлайн", color: "border-amber-200/20 bg-amber-200/[.06] text-amber-100", expired: false };
  return { label: "В сроке", color: "border-cyan-200/20 bg-cyan-200/[.06] text-cyan-100", expired: false };
}

function taskStatusLabel(status: TaskProgressStatus): string {
  switch (status) {
    case "COMPLETED": return "Решено";
    case "INCORRECT": return "Нужно повторить";
    case "IN_PROGRESS": return "В работе";
    default: return "Не начато";
  }
}

function taskStatusIcon(status: TaskProgressStatus) {
  if (status === "COMPLETED") return <CheckCircle2 aria-hidden="true" className="size-4 text-emerald-200" />;
  if (status === "INCORRECT") return <CircleAlert aria-hidden="true" className="size-4 text-amber-200" />;
  return <Circle aria-hidden="true" className="size-4 text-slate-500" />;
}

function difficultyName(value: Difficulty): string {
  if (value === "easy") return "Лёгкое";
  if (value === "hard") return "Сложное";
  return "Среднее";
}

function AssignStudents({ homeworkId, currentStudentIds, onAssigned }: { homeworkId: string; currentStudentIds: Set<string>; onAssigned: () => void }) {
  const [open, setOpen] = useState(false);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function showCandidates() {
    setOpen((value) => !value);
    setError(null);
    if (candidates.length) return;
    setLoading(true);
    try {
      const response = await fetch("/api/homework/students", { headers: { Accept: "application/json" }, cache: "no-store" });
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message = body && typeof body === "object" && "error" in body ? String(body.error) : "Не удалось загрузить учеников.";
        throw new Error(message);
      }
      const data = body as { students?: Candidate[] };
      setCandidates(data.students ?? []);
    } catch (fetchError) {
      setError(fetchError instanceof Error ? fetchError.message : "Не удалось загрузить учеников.");
    } finally {
      setLoading(false);
    }
  }

  async function submit() {
    if (!selected.length || pending) return;
    setPending(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(`/api/homework/${encodeURIComponent(homeworkId)}/assign`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ studentIds: selected }),
      });
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message = body && typeof body === "object" && "error" in body ? String(body.error) : "Не удалось назначить работу.";
        throw new Error(message);
      }
      const result = body as { addedCount?: number };
      setNotice(result.addedCount ? `Добавлено назначений: ${result.addedCount}.` : "Выбранные ученики уже получили эту работу.");
      setSelected([]);
      onAssigned();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Не удалось назначить работу.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mt-5">
      <Button type="button" variant="secondary" size="sm" onClick={showCandidates} aria-expanded={open}>
        <Plus aria-hidden="true" className="size-4" /> {open ? "Скрыть список учеников" : "Назначить ученикам"}
      </Button>
      {open && (
        <div className="mt-4 rounded-2xl border border-white/[.07] bg-black/10 p-4">
          <h3 className="text-sm font-semibold text-white">Новые назначения</h3>
          {loading ? <p role="status" className="mt-3 inline-flex items-center gap-2 text-sm text-slate-400"><LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> Загружаем учеников…</p> : candidates.length ? (
            <fieldset className="mt-3">
              <legend className="sr-only">Выберите учеников</legend>
              <ul className="grid gap-2 sm:grid-cols-2">
                {candidates.map((candidate) => {
                  const alreadyAssigned = currentStudentIds.has(candidate.id);
                  const checked = selected.includes(candidate.id);
                  const label = candidate.name?.trim() || candidate.email || "Ученик";
                  return (
                    <li key={candidate.id}>
                      <label className={`flex min-h-12 items-center gap-3 rounded-xl border px-3 py-2 ${alreadyAssigned ? "cursor-not-allowed border-white/[.05] opacity-60" : "cursor-pointer border-white/[.08] hover:border-white/[.15]"}`}>
                        <input type="checkbox" checked={alreadyAssigned || checked} disabled={alreadyAssigned} onChange={() => setSelected((ids) => checked ? ids.filter((id) => id !== candidate.id) : [...ids, candidate.id])} className="size-4 accent-violet-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300" />
                        <span className="min-w-0"><span className="block truncate text-sm text-slate-100">{label}</span><span className="block truncate text-xs text-slate-500">{alreadyAssigned ? "Уже назначено" : candidate.email ?? ""}</span></span>
                      </label>
                    </li>
                  );
                })}
              </ul>
              <Button type="button" size="sm" onClick={submit} disabled={pending || !selected.length} className="mt-4">
                {pending ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <Check aria-hidden="true" className="size-4" />}
                {pending ? "Назначаем…" : `Назначить выбранным (${selected.length})`}
              </Button>
            </fieldset>
          ) : !loading ? <p className="mt-3 text-sm text-slate-400">Аккаунты учеников не найдены.</p> : null}
          {error && <p role="alert" className="mt-3 text-sm text-rose-200">{error}</p>}
          {notice && <p role="status" className="mt-3 text-sm text-emerald-200">{notice}</p>}
        </div>
      )}
    </div>
  );
}

export function HomeworkDetailClient({ homeworkId }: { homeworkId: string }) {
  const [homework, setHomework] = useState<HomeworkDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [completing, setCompleting] = useState(false);
  const [completeError, setCompleteError] = useState<string | null>(null);
  const [completeNotice, setCompleteNotice] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setNotFound(false);
    fetch(`/api/homework/${encodeURIComponent(homeworkId)}`, { signal: controller.signal, headers: { Accept: "application/json" }, cache: "no-store" })
      .then(async (response) => {
        const body: unknown = await response.json().catch(() => null);
        if (response.status === 404) {
          setNotFound(true);
          return null;
        }
        if (!response.ok) {
          const message = body && typeof body === "object" && "error" in body ? String(body.error) : "Не удалось загрузить домашнее задание.";
          throw new Error(message);
        }
        return body as { homework?: HomeworkDetail };
      })
      .then((result) => {
        if (!result) return;
        if (!result.homework) throw new Error("Сервер вернул некорректные данные.");
        setHomework(result.homework);
        setError(null);
      })
      .catch((fetchError: unknown) => {
        if (fetchError instanceof Error && fetchError.name === "AbortError") return;
        setError(fetchError instanceof Error ? fetchError.message : "Не удалось загрузить домашнее задание.");
      })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [homeworkId, refreshKey]);

  async function complete() {
    if (completing || !homework || homework.viewer.type !== "student") return;
    setCompleting(true);
    setCompleteError(null);
    setCompleteNotice(null);
    try {
      const response = await fetch(`/api/homework/${encodeURIComponent(homework.id)}/complete`, {
        method: "POST",
        headers: { Accept: "application/json" },
      });
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message = body && typeof body === "object" && "error" in body ? String(body.error) : "Не удалось завершить работу.";
        throw new Error(message);
      }
      const result = body as { late?: boolean };
      setCompleteNotice(result.late ? "Работа завершена с опозданием." : "Домашнее задание завершено.");
      setRefreshKey((key) => key + 1);
    } catch (submitError) {
      setCompleteError(submitError instanceof Error ? submitError.message : "Не удалось завершить работу.");
    } finally {
      setCompleting(false);
    }
  }

  if (loading && !homework) {
    return <main id="main-content" className="page-shell grid min-h-72 place-items-center py-16"><p role="status" className="inline-flex items-center gap-2 text-sm text-slate-400"><LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> Загружаем домашнее задание…</p></main>;
  }

  if (notFound) {
    return (
      <main id="main-content" className="page-shell grid min-h-[50vh] place-items-center py-16">
        <section className="max-w-lg rounded-3xl border border-white/[.08] bg-panel/70 p-7 text-center">
          <TriangleAlert aria-hidden="true" className="mx-auto size-8 text-amber-200" />
          <h1 className="mt-4 text-xl font-bold text-white">Домашнее задание не найдено</h1>
          <p className="mt-2 text-sm leading-6 text-slate-400">Возможно, ссылка устарела или у вашей учётной записи нет доступа к этому назначению.</p>
          <Link href="/homework" className={buttonClassName({ size: "sm", className: "mt-5" })}><ArrowLeft aria-hidden="true" className="size-4" /> К списку заданий</Link>
        </section>
      </main>
    );
  }

  if (error && !homework) {
    return (
      <main id="main-content" className="page-shell grid min-h-[50vh] place-items-center py-16">
        <section role="alert" className="max-w-lg rounded-3xl border border-rose-200/15 bg-panel/70 p-7 text-center">
          <TriangleAlert aria-hidden="true" className="mx-auto size-8 text-rose-200" />
          <h1 className="mt-4 text-xl font-bold text-white">Не удалось загрузить задание</h1>
          <p className="mt-2 text-sm leading-6 text-slate-400">{error}</p>
          {error.toLocaleLowerCase("ru-RU").includes("войдите") && <Link href={`/auth/signin?callbackUrl=${encodeURIComponent(`/homework/${homeworkId}`)}`} className={buttonClassName({ size: "sm", className: "mt-5" })}>Войти</Link>}
          <button type="button" onClick={() => setRefreshKey((key) => key + 1)} className="mt-5 rounded-xl px-4 py-2 text-sm font-semibold text-cyan-100 hover:bg-white/[.06]">Повторить</button>
        </section>
      </main>
    );
  }

  if (!homework) return null;

  const studentViewer = homework.viewer.type === "student" ? homework.viewer : null;
  const staffViewer = homework.viewer.type === "teacher" ? homework.viewer : null;
  const isComplete = studentViewer?.status === "COMPLETED";
  const deadline = deadlineState(homework.deadline, isComplete ? studentViewer?.completedAt ?? null : null);
  const currentStudentIds = new Set(staffViewer?.assignments.map((assignment) => assignment.userId) ?? []);
  const completeCount = studentViewer ? homework.tasks.filter((task) => task.status === "COMPLETED").length : 0;
  const canComplete = studentViewer && completeCount === homework.tasks.length && homework.tasks.length > 0 && !isComplete;

  return (
    <main id="main-content" className="page-shell pb-16 pt-10 sm:pb-24 sm:pt-14">
      <Link href="/homework" className="inline-flex min-h-10 items-center gap-2 rounded-lg text-sm font-medium text-slate-400 hover:text-cyan-100"><ArrowLeft aria-hidden="true" className="size-4" /> К домашним заданиям</Link>
      <header className="mt-6 rounded-3xl border border-white/[.08] bg-panel/70 p-5 sm:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="max-w-3xl">
            <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[.17em] text-cyan-200"><CalendarClock aria-hidden="true" className="size-4" /> {studentViewer ? "Назначено вам" : "Домашнее задание"}</p>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-white sm:text-3xl">{homework.title}</h1>
            {homework.description && <p className="mt-3 whitespace-pre-line text-sm leading-6 text-slate-300">{homework.description}</p>}
          </div>
          <span className={`inline-flex shrink-0 items-center gap-2 self-start rounded-full border px-3 py-2 text-xs font-semibold ${deadline.color}`}>
            {deadline.expired ? <TriangleAlert aria-hidden="true" className="size-4" /> : isComplete ? <CheckCircle2 aria-hidden="true" className="size-4" /> : <CalendarClock aria-hidden="true" className="size-4" />}
            {deadline.label}
          </span>
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-400">
          <span>Срок: <time dateTime={homework.deadline}>{formatDate(homework.deadline)}</time></span>
          {studentViewer?.assignedAt && <span>Назначено: {formatDate(studentViewer.assignedAt)}</span>}
          <span>{homework.taskCount} {homework.taskCount === 1 ? "задание" : "заданий"}</span>
        </div>

        {studentViewer && (
          <div className="mt-6">
            <div className="mb-2 flex items-center justify-between gap-3 text-xs text-slate-300"><span>Прогресс</span><span>{completeCount}/{homework.tasks.length} · {homework.progressPercent}%</span></div>
            <div role="progressbar" aria-label="Прогресс домашнего задания" aria-valuemin={0} aria-valuemax={100} aria-valuenow={homework.progressPercent} className="h-2.5 overflow-hidden rounded-full bg-white/[.08]">
              <div className="h-full rounded-full bg-gradient-to-r from-violet-400 to-cyan-300 transition-[width]" style={{ width: `${homework.progressPercent}%` }} />
            </div>
          </div>
        )}
      </header>

      {error && <p role="status" className="mt-4 rounded-xl border border-amber-200/15 bg-amber-200/[.04] p-3 text-sm text-amber-100">{error}</p>}
      {deadline.expired && !isComplete && <p role="status" className="mt-4 rounded-xl border border-rose-200/15 bg-rose-200/[.035] p-4 text-sm leading-6 text-rose-100">Срок сдачи истёк. Вы всё ещё можете решить задания; завершение будет отмечено как просроченное.</p>}

      <section aria-labelledby="homework-tasks-title" className="mt-7">
        <div className="flex items-end justify-between gap-4">
          <div><p className="text-xs font-bold uppercase tracking-[.16em] text-violet-200">Практика</p><h2 id="homework-tasks-title" className="mt-2 text-xl font-bold text-white">Задания в работе</h2></div>
          {studentViewer && <span className="text-xs text-slate-400">{completeCount} выполнено</span>}
        </div>
        <ol className="mt-4 space-y-3">
          {homework.tasks.map((task, index) => (
            <li key={task.id}>
              <article className="rounded-2xl border border-white/[.08] bg-panel/60 p-4 sm:p-5">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="grid size-7 place-items-center rounded-full border border-violet-200/15 bg-violet-200/[.06] text-xs font-bold text-violet-100">{index + 1}</span>
                      <h3 className="text-base font-bold text-white">Задание {task.taskNumber}</h3>
                      <span className="rounded-full border border-white/[.08] px-2.5 py-1 text-[10px] text-slate-400">{difficultyName(task.difficulty)}</span>
                      {task.topic && <span className="rounded-full border border-cyan-200/10 bg-cyan-200/[.04] px-2.5 py-1 text-[10px] text-cyan-100">{task.topic}</span>}
                    </div>
                    <TaskStatement condition={task.condition} className="mt-3 text-sm leading-6 text-slate-300" />
                    {studentViewer && <p className="mt-3 inline-flex items-center gap-2 text-xs text-slate-400">{taskStatusIcon(task.status)} {taskStatusLabel(task.status)}{task.attemptCount > 0 ? ` · попыток: ${task.attemptCount}` : ""}</p>}
                  </div>
                  {studentViewer && (
                    <Link href={`/tasks/${encodeURIComponent(task.id)}?homeworkAssignmentId=${encodeURIComponent(studentViewer.assignmentId)}`} className={buttonClassName({ variant: task.status === "COMPLETED" ? "secondary" : "primary", size: "sm", className: "shrink-0" })}>
                      {task.status === "COMPLETED" ? "Открыть задачу" : task.status === "INCORRECT" ? "Повторить решение" : task.status === "IN_PROGRESS" ? "Продолжить" : "Решать"}<ArrowRight aria-hidden="true" className="size-4" />
                    </Link>
                  )}
                </div>
              </article>
            </li>
          ))}
        </ol>
      </section>

      {studentViewer && (
        <section aria-labelledby="homework-submit-title" className="mt-6 rounded-3xl border border-white/[.08] bg-panel/70 p-5 sm:p-7">
          <h2 id="homework-submit-title" className="text-lg font-bold text-white">Завершение</h2>
          {isComplete ? (
            <p role="status" className="mt-3 inline-flex items-center gap-2 text-sm text-emerald-100"><CheckCircle2 aria-hidden="true" className="size-5" /> Работа завершена{studentViewer.completedAt ? ` · ${formatDate(studentViewer.completedAt)}` : ""}{deadline.label === "Сдано с опозданием" ? " (с опозданием)" : ""}</p>
          ) : canComplete ? (
            <>
              <p className="mt-2 text-sm leading-6 text-slate-400">Все задания решены. Подтвердите завершение домашней работы.</p>
              <Button type="button" onClick={complete} disabled={completing} className="mt-4">
                {completing ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <Check aria-hidden="true" className="size-4" />}
                {completing ? "Завершаем…" : "Завершить домашнюю работу"}
              </Button>
            </>
          ) : <p className="mt-2 text-sm leading-6 text-slate-400">Решите все задания, чтобы завершить работу. Результаты привязываются к вашему аккаунту.</p>}
          {completeError && <p role="alert" className="mt-3 text-sm text-rose-200">{completeError}</p>}
          {completeNotice && <p role="status" className="mt-3 text-sm text-emerald-200">{completeNotice}</p>}
        </section>
      )}

      {staffViewer && (
        <section aria-labelledby="homework-students-title" className="mt-6 rounded-3xl border border-white/[.08] bg-panel/70 p-5 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><p className="text-xs font-bold uppercase tracking-[.16em] text-violet-200">Назначения</p><h2 id="homework-students-title" className="mt-2 text-lg font-bold text-white">Ученики</h2></div>
            <span className="text-xs text-slate-400">{staffViewer.assignments.length} назначено · {staffViewer.assignments.filter((assignment) => assignment.status === "COMPLETED").length} завершили</span>
          </div>
          {staffViewer.assignments.length ? (
            <ul className="mt-4 divide-y divide-white/[.06]">
              {staffViewer.assignments.map((assignment) => (
                <li key={assignment.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div><p className="text-sm font-semibold text-slate-100">{assignment.studentName}</p>{assignment.studentEmail && <p className="mt-0.5 text-xs text-slate-500">{assignment.studentEmail}</p>}</div>
                  <p className="text-xs text-slate-400">{assignment.completedCount}/{assignment.taskCount} заданий · {assignment.status === "COMPLETED" ? "Завершено" : assignment.status === "IN_PROGRESS" ? "В работе" : "Назначено"}</p>
                </li>
              ))}
            </ul>
          ) : <p className="mt-4 text-sm text-slate-400">Эта работа пока никому не назначена.</p>}
          <AssignStudents homeworkId={homework.id} currentStudentIds={currentStudentIds} onAssigned={() => setRefreshKey((key) => key + 1)} />
        </section>
      )}
    </main>
  );
}
