"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, CalendarClock, Check, LoaderCircle, TriangleAlert } from "lucide-react";
import { Button, buttonClassName } from "@/components/ui/button";
import { TaskStatement } from "@/components/tasks/task-statement";
import { DEFAULT_HOMEWORK_DEADLINE_DAYS, defaultHomeworkDeadline } from "@/lib/homework/defaults";
import type { Difficulty } from "@/lib/tasks/types";

interface SelectableTask {
  id: string;
  taskNumber: number;
  topic: string | null;
  difficulty: Difficulty;
  condition: string;
}

interface StudentCandidate {
  id: string;
  name: string | null;
  email: string | null;
}

function nextWeekDateTime(): string {
  const next = defaultHomeworkDeadline();
  next.setSeconds(0, 0);
  const offset = next.getTimezoneOffset() * 60_000;
  return new Date(next.getTime() - offset).toISOString().slice(0, 16);
}

function difficultyName(value: Difficulty): string {
  if (value === "easy") return "Лёгкое";
  if (value === "hard") return "Сложное";
  return "Среднее";
}

export function HomeworkCreateForm() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [deadline, setDeadline] = useState(nextWeekDateTime);
  const [tasks, setTasks] = useState<SelectableTask[]>([]);
  const [students, setStudents] = useState<StudentCandidate[]>([]);
  const [taskMode, setTaskMode] = useState<"custom" | "full_exam">("full_exam");
  const [assignmentMode, setAssignmentMode] = useState<"all" | "selected" | "draft">("all");
  const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>([]);
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [taskFilter, setTaskFilter] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    Promise.all([
      fetch("/api/tasks?page=1&limit=50", { signal: controller.signal, headers: { Accept: "application/json" }, cache: "no-store" }),
      fetch("/api/homework/students", { signal: controller.signal, headers: { Accept: "application/json" }, cache: "no-store" }),
    ])
      .then(async ([tasksResponse, studentsResponse]) => {
        const [taskBody, studentBody]: unknown[] = await Promise.all([
          tasksResponse.json().catch(() => null),
          studentsResponse.json().catch(() => null),
        ]);
        if (!tasksResponse.ok) throw new Error("Не удалось загрузить каталог заданий.");
        if (!studentsResponse.ok) {
          const message = studentBody && typeof studentBody === "object" && "error" in studentBody ? String(studentBody.error) : "Не удалось загрузить список учеников.";
          throw new Error(message);
        }
        const taskList = taskBody && typeof taskBody === "object" && "tasks" in taskBody && Array.isArray(taskBody.tasks) ? taskBody.tasks as SelectableTask[] : [];
        const studentList = studentBody && typeof studentBody === "object" && "students" in studentBody && Array.isArray(studentBody.students) ? studentBody.students as StudentCandidate[] : [];
        setTasks(taskList);
        setStudents(studentList);
        setLoadError(null);
      })
      .catch((fetchError: unknown) => {
        if (fetchError instanceof Error && fetchError.name === "AbortError") return;
        setLoadError(fetchError instanceof Error ? fetchError.message : "Не удалось загрузить необходимые данные.");
      })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, []);

  const filteredTasks = useMemo(() => {
    const query = taskFilter.trim().toLocaleLowerCase("ru-RU");
    if (!query) return tasks;
    return tasks.filter((task) => String(task.taskNumber).includes(query) || (task.topic ?? "").toLocaleLowerCase("ru-RU").includes(query) || task.condition.toLocaleLowerCase("ru-RU").includes(query));
  }, [taskFilter, tasks]);

  function toggleId(id: string, selected: string[], update: (value: string[]) => void) {
    update(selected.includes(id) ? selected.filter((item) => item !== id) : [...selected, id]);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    if (!title.trim()) {
      setError("Укажите название домашнего задания.");
      return;
    }
    if (taskMode === "custom" && !selectedTaskIds.length) {
      setError("Выберите хотя бы одно задание.");
      return;
    }
    if (assignmentMode === "all" && !students.length) {
      setError("Пока нет зарегистрированных учеников для автоматического назначения.");
      return;
    }
    const deadlineDate = new Date(deadline);
    if (!deadline || !Number.isFinite(deadlineDate.getTime()) || deadlineDate.getTime() <= Date.now()) {
      setError("Дедлайн должен быть в будущем.");
      return;
    }

    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/homework", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim() || null,
          deadline: new Date(deadline).toISOString(),
          taskMode,
          taskIds: taskMode === "full_exam" ? [] : selectedTaskIds,
          assignToAllStudents: assignmentMode === "all",
          studentIds: assignmentMode === "selected" ? selectedStudentIds : [],
        }),
      });
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message = body && typeof body === "object" && "error" in body ? String(body.error) : "Не удалось создать домашнее задание.";
        throw new Error(message);
      }
      const result = body as { homework?: { id?: string } };
      const id = result.homework?.id;
      if (!id) throw new Error("Сервер создал задание, но не вернул его идентификатор.");
      router.push(`/homework/${encodeURIComponent(id)}`);
      router.refresh();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Не удалось создать домашнее задание.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="page-shell pb-16 pt-10 sm:pb-24 sm:pt-14">
      <Link href="/homework" className="inline-flex min-h-10 items-center gap-2 rounded-lg text-sm font-medium text-slate-400 hover:text-cyan-100"><ArrowLeft aria-hidden="true" className="size-4" /> К домашним заданиям</Link>
      <header className="mt-6 max-w-3xl">
        <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[.18em] text-cyan-200"><CalendarClock aria-hidden="true" className="size-4" /> Для учителя</p>
        <h1 className="mt-3 text-3xl font-bold tracking-tight text-white sm:text-4xl">Новое домашнее задание</h1>
        <p className="mt-2 text-sm leading-6 text-slate-400">По умолчанию сайт соберёт полный вариант ЕГЭ из 27 заданий и назначит его всем ученикам. Дедлайн — через неделю; режим заданий, получателей и срок можно изменить.</p>
      </header>

      {loading ? (
        <div role="status" className="mt-8 flex min-h-36 items-center justify-center gap-2 rounded-3xl border border-white/[.08] bg-panel/60 text-sm text-slate-400"><LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> Загружаем каталог и список учеников…</div>
      ) : loadError ? (
        <div role="alert" className="mt-8 rounded-3xl border border-rose-200/15 bg-rose-200/[.035] p-5 text-sm text-rose-100">{loadError}<p className="mt-2 text-xs text-slate-400">Для создания заданий требуется подключённая база данных и роль учителя или администратора.</p></div>
      ) : (
        <form onSubmit={submit} className="mt-8 space-y-6" noValidate>
          <section aria-labelledby="homework-info-title" className="rounded-3xl border border-white/[.08] bg-panel/70 p-5 sm:p-7">
            <h2 id="homework-info-title" className="text-lg font-bold text-white">Основная информация</h2>
            <div className="mt-5 grid gap-5 md:grid-cols-2">
              <div>
                <label htmlFor="homework-title" className="mb-2 block text-sm font-medium text-slate-200">Название <span className="text-rose-200">*</span></label>
                <input id="homework-title" name="title" type="text" required maxLength={120} value={title} onChange={(event) => setTitle(event.target.value)} className="min-h-12 w-full rounded-xl border border-white/[.12] bg-ink px-4 text-sm text-white" placeholder="Например, полный вариант ЕГЭ — тренировка 1" />
              </div>
              <div>
                <label htmlFor="homework-deadline" className="mb-2 block text-sm font-medium text-slate-200">Дедлайн <span className="text-rose-200">*</span></label>
                <input id="homework-deadline" name="deadline" type="datetime-local" required value={deadline} onChange={(event) => setDeadline(event.target.value)} className="min-h-12 w-full rounded-xl border border-white/[.12] bg-ink px-4 text-sm text-white [color-scheme:dark]" />
                <p className="mt-2 text-xs text-slate-500">По умолчанию срок выставлен через {DEFAULT_HOMEWORK_DEADLINE_DAYS} дней. Дату и время можно изменить.</p>
              </div>
              <div className="md:col-span-2">
                <label htmlFor="homework-description" className="mb-2 block text-sm font-medium text-slate-200">Инструкция <span className="text-slate-500">(необязательно)</span></label>
                <textarea id="homework-description" name="description" rows={3} maxLength={2000} value={description} onChange={(event) => setDescription(event.target.value)} className="w-full resize-y rounded-xl border border-white/[.12] bg-ink px-4 py-3 text-sm leading-6 text-white" placeholder="Подсказки, требования к оформлению или другие пояснения" />
              </div>
            </div>
          </section>

          <fieldset className="rounded-3xl border border-white/[.08] bg-panel/70 p-5 sm:p-7">
            <legend className="px-2 text-lg font-bold text-white">Задания <span className="text-rose-200">*</span></legend>
            <div role="group" aria-label="Способ формирования набора заданий" className="mt-2 grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                aria-pressed={taskMode === "custom"}
                onClick={() => setTaskMode("custom")}
                className={`min-h-12 rounded-xl border px-4 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 ${taskMode === "custom" ? "border-cyan-200/30 bg-cyan-200/[.08] text-cyan-100" : "border-white/[.08] bg-white/[.02] text-slate-300 hover:border-white/[.16]"}`}
              >
                Выбрать отдельные задания
              </button>
              <button
                type="button"
                aria-pressed={taskMode === "full_exam"}
                onClick={() => setTaskMode("full_exam")}
                className={`min-h-12 rounded-xl border px-4 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 ${taskMode === "full_exam" ? "border-cyan-200/30 bg-cyan-200/[.08] text-cyan-100" : "border-white/[.08] bg-white/[.02] text-slate-300 hover:border-white/[.16]"}`}
              >
                Полный вариант ЕГЭ · 27 заданий
              </button>
            </div>

            {taskMode === "full_exam" ? (
              <div className="mt-4 rounded-2xl border border-cyan-200/15 bg-cyan-200/[.035] p-4 sm:p-5">
                <h3 className="text-sm font-bold text-white">Целый экзаменационный вариант</h3>
                <p className="mt-2 text-sm leading-6 text-slate-300">Сайт автоматически добавит по одному опубликованному заданию каждого официального номера — с 1 по 27. Если для номера доступно несколько заданий, система выберет одно случайно. Черновики в вариант не попадут.</p>
                <div className="mt-4 grid grid-cols-7 gap-2 sm:grid-cols-9" aria-label="Официальные номера заданий варианта">
                  {Array.from({ length: 27 }, (_, index) => index + 1).map((number) => (
                    <span key={number} className="grid aspect-square place-items-center rounded-lg border border-white/[.08] bg-white/[.025] text-xs font-semibold text-cyan-100">{number}</span>
                  ))}
                </div>
              </div>
            ) : (
              <>
                <p className="mt-4 text-sm text-slate-400">Выбрано: {selectedTaskIds.length}. В списке показываются только опубликованные условия и темы.</p>
                <label htmlFor="homework-task-filter" className="sr-only">Фильтр каталога заданий</label>
                <input id="homework-task-filter" type="search" value={taskFilter} onChange={(event) => setTaskFilter(event.target.value)} placeholder="Найти по номеру, теме или условию" className="mt-4 min-h-11 w-full rounded-xl border border-white/[.12] bg-ink px-4 text-sm text-white placeholder:text-slate-500" />
                {filteredTasks.length ? (
                  <ul className="mt-4 grid gap-3 md:grid-cols-2">
                    {filteredTasks.map((task) => {
                      const checked = selectedTaskIds.includes(task.id);
                      return (
                        <li key={task.id}>
                          <label className={`flex h-full cursor-pointer items-start gap-3 rounded-2xl border p-4 transition ${checked ? "border-cyan-200/25 bg-cyan-200/[.055]" : "border-white/[.07] bg-white/[.02] hover:border-white/[.14]"}`}>
                            <input type="checkbox" name="taskIds" value={task.id} checked={checked} onChange={() => toggleId(task.id, selectedTaskIds, setSelectedTaskIds)} className="mt-1 size-4 shrink-0 accent-cyan-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300" />
                            <div className="min-w-0 flex-1">
                              <span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-white">
                                Задание {task.taskNumber}<span className="rounded-full border border-white/[.08] px-2 py-0.5 text-[10px] font-medium text-slate-400">{difficultyName(task.difficulty)}</span>
                              </span>
                              {task.topic && <span className="mt-1 block text-xs text-cyan-100">{task.topic}</span>}
                              <TaskStatement condition={task.condition} preview className="mt-2 max-h-16 overflow-hidden text-xs leading-5 text-slate-400" />
                            </div>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                ) : <p className="mt-5 rounded-xl border border-dashed border-white/[.1] p-5 text-center text-sm text-slate-400">По этому запросу заданий не найдено.</p>}
              </>
            )}
          </fieldset>

          <fieldset className="rounded-3xl border border-white/[.08] bg-panel/70 p-5 sm:p-7">
            <legend className="px-2 text-lg font-bold text-white">Кому назначить</legend>
            <p className="text-sm text-slate-400">При создании сайт автоматически создаст назначения выбранным ученикам.</p>
            <div className="mt-4 grid gap-2 md:grid-cols-3">
              {([
                ["all", "Всем ученикам", students.length ? `Автоматически · ${students.length}` : "Автоматически"],
                ["selected", "Выбрать вручную", "Указать получателей"],
                ["draft", "Пока не назначать", "Сохранить как черновик"],
              ] as const).map(([mode, label, detail]) => (
                <label key={mode} className={`flex min-h-16 cursor-pointer items-center gap-3 rounded-xl border px-3 py-3 transition ${assignmentMode === mode ? "border-violet-200/25 bg-violet-200/[.05]" : "border-white/[.07] bg-white/[.02] hover:border-white/[.13]"}`}>
                  <input
                    type="radio"
                    name="assignmentMode"
                    value={mode}
                    checked={assignmentMode === mode}
                    onChange={() => setAssignmentMode(mode)}
                    className="size-4 shrink-0 accent-violet-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
                  />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-slate-100">{label}</span>
                    <span className="mt-0.5 block truncate text-xs text-slate-500">{detail}</span>
                  </span>
                </label>
              ))}
            </div>
            {assignmentMode === "all" && !students.length && (
              <p role="alert" className="mt-4 rounded-xl border border-amber-200/15 bg-amber-200/[.035] p-4 text-sm text-amber-100">Пока нет аккаунтов с ролью ученика. Выберите ручное назначение или сохранение черновика.</p>
            )}
            {assignmentMode === "selected" && (
              students.length ? (
                <>
                  <p className="mt-4 text-sm text-slate-400">Выбрано учеников: {selectedStudentIds.length}. Если никого не выбрать, домашнее задание сохранится черновиком.</p>
                  <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {students.map((student) => {
                      const checked = selectedStudentIds.includes(student.id);
                      const studentName = student.name?.trim() || student.email || "Ученик";
                      return (
                        <li key={student.id}>
                          <label className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 ${checked ? "border-violet-200/25 bg-violet-200/[.05]" : "border-white/[.07] bg-white/[.02] hover:border-white/[.13]"}`}>
                            <input type="checkbox" name="studentIds" value={student.id} checked={checked} onChange={() => toggleId(student.id, selectedStudentIds, setSelectedStudentIds)} className="size-4 shrink-0 accent-violet-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300" />
                            <span className="min-w-0"><span className="block truncate text-sm font-medium text-slate-100">{studentName}</span>{student.name && student.email && <span className="mt-0.5 block truncate text-xs text-slate-500">{student.email}</span>}</span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                </>
              ) : <p className="mt-4 rounded-xl border border-dashed border-white/[.1] p-4 text-sm text-slate-400">Пока нет аккаунтов с ролью ученика.</p>
            )}
            {assignmentMode === "draft" && <p className="mt-4 text-sm text-slate-400">Черновик не появится у учеников, пока вы не добавите назначения в карточке домашнего задания.</p>}
          </fieldset>

          {error && <p role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200/15 bg-rose-200/[.04] p-4 text-sm text-rose-100"><TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />{error}</p>}

          <div className="flex flex-col gap-3 sm:flex-row sm:justify-end">
            <Link href="/homework" className={buttonClassName({ variant: "ghost", size: "md" })}>Отмена</Link>
            <Button
              type="submit"
              size="lg"
              disabled={pending || !title.trim() || (taskMode === "custom" && !selectedTaskIds.length) || (assignmentMode === "all" && !students.length)}
            >
              {pending ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <Check aria-hidden="true" className="size-4" />}
              {pending
                ? "Создаём…"
                : assignmentMode === "all"
                  ? "Создать и назначить всем"
                  : assignmentMode === "selected" && selectedStudentIds.length
                    ? `Создать и назначить (${selectedStudentIds.length})`
                    : "Сохранить черновик"}
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}
