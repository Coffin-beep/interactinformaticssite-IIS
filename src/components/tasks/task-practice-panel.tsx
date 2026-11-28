"use client";

import { useId, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, ArrowRight, BookOpen, Check, ChevronDown, CircleHelp, LoaderCircle, RotateCw, TriangleAlert } from "lucide-react";
import BorderGlow from "@/components/reactbits/border-glow";
import { Button, buttonClassName } from "@/components/ui/button";
import type { DetailedSolution } from "@/lib/solutions/schema";
import type { PublicTask } from "@/lib/tasks/types";

interface TaskPracticePanelProps {
  task: PublicTask;
  sameTopicIds: string[];
  homeworkAssignmentId?: string;
}

type CheckResult = { correct: boolean; message: string; progressSaved?: boolean } | { error: string };
type SolutionState = "idle" | "loading" | "loaded" | "missing" | "error";

function answerHint(format: PublicTask["answerFormat"]): string {
  switch (format) {
    case "INTEGER": return "Введите целое число";
    case "DECIMAL": return "Введите число; десятичная запятая тоже подойдёт";
    case "CODE": return "Введите результат выполнения программы";
    default: return "Введите ответ";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseDetailedSolution(value: unknown): DetailedSolution | null {
  if (!isRecord(value)) return null;
  if (
    typeof value.taskId !== "string" ||
    typeof value.analysis !== "string" ||
    typeof value.key_idea !== "string" ||
    !Array.isArray(value.step_by_step) ||
    !value.step_by_step.every((step) => typeof step === "string") ||
    typeof value.answer_explanation !== "string" ||
    (value.code_example !== undefined && typeof value.code_example !== "string")
  ) {
    return null;
  }

  return {
    taskId: value.taskId,
    analysis: value.analysis,
    key_idea: value.key_idea,
    step_by_step: value.step_by_step,
    code_example: typeof value.code_example === "string" ? value.code_example : "",
    answer_explanation: value.answer_explanation,
  };
}

function responseMessage(value: unknown): string | null {
  if (!isRecord(value)) return null;
  if (typeof value.message === "string" && value.message.trim()) return value.message;
  if (typeof value.error === "string" && value.error.trim()) return value.error;
  return null;
}

interface DetailedSolutionViewProps {
  solution: DetailedSolution;
  idPrefix: string;
  isDemo: boolean;
}

function DetailedSolutionView({ solution, idPrefix, isDemo }: DetailedSolutionViewProps) {
  return (
    <section aria-labelledby={`${idPrefix}-title`} className="space-y-6 p-5 sm:p-7">
      <h2 id={`${idPrefix}-title`} className="text-lg font-semibold text-white">Подробный разбор</h2>

      <div className="grid gap-4 lg:grid-cols-2">
        <section aria-labelledby={`${idPrefix}-analysis`} className="rounded-2xl border border-white/[.07] bg-white/[.025] p-4 sm:p-5">
          <h3 id={`${idPrefix}-analysis`} className="text-sm font-semibold text-violet-100">Анализ условия</h3>
          <p className="mt-2 whitespace-pre-line text-sm leading-7 text-slate-300">{solution.analysis}</p>
        </section>
        <section aria-labelledby={`${idPrefix}-idea`} className="rounded-2xl border border-cyan-200/[.12] bg-cyan-200/[.035] p-4 sm:p-5">
          <h3 id={`${idPrefix}-idea`} className="text-sm font-semibold text-cyan-100">Ключевая идея</h3>
          <p className="mt-2 whitespace-pre-line text-sm leading-7 text-slate-300">{solution.key_idea}</p>
        </section>
      </div>

      <section aria-labelledby={`${idPrefix}-steps`}>
        <h3 id={`${idPrefix}-steps`} className="text-sm font-semibold text-white">Пошаговое решение</h3>
        <ol className="mt-4 space-y-3">
          {solution.step_by_step.map((step, index) => (
            <li key={`${index}-${step}`} className="flex items-start gap-3 rounded-2xl border border-white/[.06] bg-black/10 p-4">
              <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-full border border-violet-200/20 bg-violet-200/[.08] text-xs font-bold text-violet-100">
                {index + 1}
              </span>
              <p className="min-w-0 whitespace-pre-line text-sm leading-7 text-slate-300">{step.replace(/^Шаг\s+\d+\s*:\s*/i, "")}</p>
            </li>
          ))}
        </ol>
      </section>

      {solution.code_example.trim() && (
        <section aria-labelledby={`${idPrefix}-code`}>
          <h3 id={`${idPrefix}-code`} className="text-sm font-semibold text-white">Пример на Python</h3>
          <div
            role="region"
            aria-label="Прокручиваемый пример кода на Python"
            tabIndex={0}
            className="mt-3 max-w-full overflow-x-auto overscroll-x-contain rounded-2xl border border-white/[.09] bg-[#080b16] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
          >
            <pre dir="ltr" className="w-max min-w-full p-4 text-left text-sm leading-6 text-cyan-100"><code>{solution.code_example}</code></pre>
          </div>
        </section>
      )}

      <section aria-labelledby={`${idPrefix}-answer`} className="rounded-2xl border border-emerald-200/[.12] bg-emerald-200/[.035] p-4 sm:p-5">
        <h3 id={`${idPrefix}-answer`} className="text-sm font-semibold text-emerald-100">Почему ответ такой</h3>
        <p className="mt-2 whitespace-pre-line text-sm leading-7 text-slate-300">{solution.answer_explanation}</p>
      </section>

      {isDemo && <p className="text-xs leading-5 text-amber-200/80">Демонстрационный разбор к синтетическому заданию.</p>}
    </section>
  );
}

export function TaskPracticePanel({ task, sameTopicIds, homeworkAssignmentId }: TaskPracticePanelProps) {
  const router = useRouter();
  const prefersReducedMotion = useReducedMotion() ?? false;
  const generatedId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const solutionId = `${generatedId || "task-solution"}-content`;
  const [answer, setAnswer] = useState("");
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<CheckResult | null>(null);
  const [randomLoading, setRandomLoading] = useState(false);
  const [solutionState, setSolutionState] = useState<SolutionState>("idle");
  const [solution, setSolution] = useState<DetailedSolution | null>(null);
  const [solutionVisible, setSolutionVisible] = useState(false);
  const [solutionMessage, setSolutionMessage] = useState<string | null>(null);

  function resetSolution() {
    setSolutionState("idle");
    setSolution(null);
    setSolutionMessage(null);
    setSolutionVisible(false);
  }

  async function checkAnswer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!answer.trim() || checking) return;
    setChecking(true);
    setResult(null);
    resetSolution();
    try {
      const response = await fetch(`/api/tasks/${encodeURIComponent(task.id)}/check`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ answer, ...(homeworkAssignmentId ? { homeworkAssignmentId } : {}) }),
      });
      const body: unknown = await response.json();
      if (!response.ok) {
        const error = body && typeof body === "object" && "error" in body ? String(body.error) : "Не удалось проверить ответ.";
        throw new Error(error);
      }
      setResult(body as CheckResult);
    } catch (error) {
      setResult({ error: error instanceof Error ? error.message : "Не удалось проверить ответ. Попробуйте ещё раз." });
    } finally {
      setChecking(false);
    }
  }

  function handleAnswerChange(value: string) {
    setAnswer(value);
    if (result) setResult(null);
    resetSolution();
  }

  async function toggleDetailedSolution() {
    if (solutionState === "loading") return;
    if (solutionState === "loaded" || solutionState === "missing") {
      setSolutionVisible((visible) => !visible);
      return;
    }

    setSolutionVisible(true);
    setSolutionState("loading");
    setSolutionMessage(null);
    try {
      const response = await fetch(`/api/tasks/${encodeURIComponent(task.id)}/solution`, {
        headers: { Accept: "application/json" },
        cache: "no-store",
      });
      const body: unknown = await response.json().catch(() => null);
      const message = responseMessage(body);

      if (response.status === 404 || (response.ok && isRecord(body) && body.found === false)) {
        setSolutionState("missing");
        setSolutionMessage(message ?? "Разбор для этого задания пока не добавлен.");
        return;
      }
      if (!response.ok) throw new Error(message ?? "Не удалось загрузить разбор. Попробуйте позже.");
      if (!isRecord(body) || body.found !== true) {
        throw new Error("Сервер вернул некорректный ответ при загрузке разбора.");
      }

      const parsedSolution = parseDetailedSolution(body.solution);
      if (!parsedSolution) throw new Error("Данные разбора имеют неверный формат.");
      setSolution(parsedSolution);
      setSolutionState("loaded");
    } catch (error) {
      setSolutionState("error");
      setSolutionMessage(error instanceof Error ? error.message : "Не удалось загрузить разбор. Попробуйте позже.");
    }
  }

  function openRandomTask() {
    if (randomLoading) return;
    const candidates = sameTopicIds.filter((id) => id !== task.id);
    if (candidates.length) {
      const nextId = candidates[Math.floor(Math.random() * candidates.length)];
      if (nextId) router.push(`/tasks/${encodeURIComponent(nextId)}`);
      return;
    }
    setRandomLoading(true);
    const params = new URLSearchParams({ page: "1", limit: "50" });
    if (task.topic) params.set("topic", task.topic);
    fetch(`/api/tasks?${params}`)
      .then(async (response) => {
        const data: unknown = await response.json();
        if (!response.ok) throw new Error("Could not load topic tasks");
        return data as { tasks?: Array<{ id: string }> };
      })
      .then((data) => {
        const ids = (data.tasks ?? []).map((item) => item.id).filter((id) => id !== task.id);
        if (ids.length) {
          const nextId = ids[Math.floor(Math.random() * ids.length)];
          if (nextId) router.push(`/tasks/${encodeURIComponent(nextId)}`);
          else router.push("/tasks");
        } else {
          router.push("/tasks");
        }
      })
      .catch(() => router.push("/tasks"))
      .finally(() => setRandomLoading(false));
  }

  const hasCheckResult = result !== null && "correct" in result;
  const solutionButtonLabel = solutionState === "loading"
    ? "Загружаем разбор…"
    : solutionState === "error"
      ? "Повторить загрузку разбора"
      : solutionVisible
        ? "Скрыть подробный разбор"
        : "Открыть подробный разбор";

  return (
    <section aria-label="Проверка ответа" className="space-y-5">
      <form onSubmit={checkAnswer} className="rounded-3xl border border-white/[.09] bg-panel/80 p-5 shadow-soft sm:p-7">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <CircleHelp aria-hidden="true" className="size-4 text-violet-200" /> Ваш ответ
        </div>
        <label htmlFor="task-answer" className="sr-only">Ответ на задание {task.taskNumber}</label>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          <input
            id="task-answer"
            name="answer"
            value={answer}
            onChange={(event) => handleAnswerChange(event.target.value)}
            autoComplete="off"
            maxLength={5000}
            placeholder={answerHint(task.answerFormat)}
            aria-describedby="answer-format-hint"
            className="min-h-12 min-w-0 flex-1 rounded-xl border border-white/[.12] bg-ink px-4 text-sm text-white placeholder:text-slate-400"
          />
          <Button type="submit" size="lg" disabled={!answer.trim() || checking}>
            {checking ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <Check aria-hidden="true" className="size-4" />}
            {checking ? "Проверяем…" : "Проверить"}
          </Button>
        </div>
        <p id="answer-format-hint" className="mt-2 text-xs text-slate-400">{answerHint(task.answerFormat)}. Пробелы по краям не учитываются.</p>
        <div aria-live="polite" aria-atomic="true" className="mt-4">
          {result && "correct" in result && (
            <BorderGlow
              className={prefersReducedMotion ? "pointer-events-none" : ""}
              backgroundColor={result.correct ? "#071a14" : "#1b0b12"}
              glowColor={result.correct ? "153 68 62" : "350 78 66"}
              colors={result.correct ? ["#34d399", "#10b981", "#a7f3d0"] : ["#fb7185", "#f43f5e", "#fecdd3"]}
              borderRadius={18}
              glowRadius={12}
              glowIntensity={0.58}
              coneSpread={30}
              fillOpacity={0.2}
            >
              <div className="flex items-start gap-3 p-4">
                {result.correct ? <Check aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-emerald-200" /> : <TriangleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-rose-200" />}
                <div>
                  <p className={`font-semibold ${result.correct ? "text-emerald-100" : "text-rose-100"}`}>{result.correct ? "Верно!" : "Пока не совпало"}</p>
                  <p className="mt-1 text-sm text-slate-300">{result.message}</p>
                  {result.progressSaved === false && (
                    <p className="mt-2 text-xs leading-5 text-slate-400">Попытка не сохранена. <Link href="/auth/signin" className="font-semibold text-cyan-200 hover:text-white">Войдите</Link>, чтобы вести личный прогресс.</p>
                  )}
                </div>
              </div>
            </BorderGlow>
          )}
          {result && "error" in result && (
            <div role="alert" className="flex items-start gap-3 rounded-2xl border border-amber-200/15 bg-amber-200/[.045] p-4 text-sm text-amber-100">
              <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              <p>{result.error}</p>
            </div>
          )}
        </div>
      </form>

      {hasCheckResult && (
        <div className="rounded-3xl border border-white/[.08] bg-white/[.025]">
          <Button
            type="button"
            variant="ghost"
            aria-expanded={solutionVisible}
            aria-controls={solutionId}
            aria-busy={solutionState === "loading"}
            disabled={solutionState === "loading"}
            onClick={toggleDetailedSolution}
            className="flex min-h-14 w-full items-center justify-between gap-4 rounded-3xl px-5 text-left text-sm font-semibold text-violet-100 hover:bg-white/[.035] sm:px-7"
          >
            <span className="inline-flex items-center gap-2">
              {solutionState === "loading" ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <BookOpen aria-hidden="true" className="size-4" />}
              {solutionButtonLabel}
            </span>
            <ChevronDown aria-hidden="true" className={`size-4 shrink-0 transition-transform ${solutionVisible ? "rotate-180" : ""}`} />
          </Button>
          <div id={solutionId} aria-busy={solutionState === "loading"}>
            <AnimatePresence initial={false}>
              {solutionVisible && (
                <motion.div
                  key="solution-panel"
                  initial={prefersReducedMotion ? false : { height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: prefersReducedMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
                  className="overflow-hidden border-t border-white/[.07]"
                >
                  {solutionState === "loading" && (
                    <p role="status" className="flex items-center gap-2 p-5 text-sm text-slate-300 sm:p-7">
                      <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> Загружаем подробный разбор…
                    </p>
                  )}
                  {solutionState === "missing" && (
                    <p role="status" className="p-5 text-sm leading-7 text-slate-300 sm:p-7">
                      {solutionMessage ?? "Разбор для этого задания пока не добавлен."}
                    </p>
                  )}
                  {solutionState === "error" && (
                    <p role="alert" className="p-5 text-sm leading-7 text-amber-100 sm:p-7">
                      {solutionMessage ?? "Не удалось загрузить разбор. Нажмите кнопку, чтобы повторить попытку."}
                    </p>
                  )}
                  {solutionState === "loaded" && solution && (
                    <DetailedSolutionView solution={solution} idPrefix={generatedId || "task-solution"} isDemo={task.isDemo ?? false} />
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <button type="button" onClick={() => router.push("/tasks")} className={buttonClassName({ variant: "ghost", size: "sm", className: "justify-start" })}>
          <ArrowLeft aria-hidden="true" className="size-4" /> К каталогу
        </button>
        <Button type="button" variant="secondary" onClick={openRandomTask} disabled={randomLoading}>
          {randomLoading ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <RotateCw aria-hidden="true" className="size-4" />}
          Случайное задание по теме
          <ArrowRight aria-hidden="true" className="size-4" />
        </Button>
      </div>
    </section>
  );
}
