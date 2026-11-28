"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { useReducedMotion } from "framer-motion";
import { ArrowLeft, ArrowRight, Check, CircleHelp, LoaderCircle, RotateCw, TriangleAlert } from "lucide-react";
import BorderGlow from "@/components/reactbits/border-glow";
import { Button, buttonClassName } from "@/components/ui/button";
import type { TaskDetail } from "@/lib/tasks/service";

interface TaskPracticePanelProps {
  task: TaskDetail;
  sameTopicIds: string[];
}

type CheckResult = { correct: boolean; message: string } | { error: string };

function answerHint(format: TaskDetail["answerFormat"]): string {
  switch (format) {
    case "INTEGER": return "Введите целое число";
    case "DECIMAL": return "Введите число; десятичная запятая тоже подойдёт";
    case "CODE": return "Введите результат выполнения программы";
    default: return "Введите ответ";
  }
}

export function TaskPracticePanel({ task, sameTopicIds }: TaskPracticePanelProps) {
  const router = useRouter();
  const prefersReducedMotion = useReducedMotion() ?? false;
  const [answer, setAnswer] = useState("");
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<CheckResult | null>(null);
  const [randomLoading, setRandomLoading] = useState(false);
  const [showSolution, setShowSolution] = useState(false);

  async function checkAnswer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!answer.trim() || checking) return;
    setChecking(true);
    setResult(null);
    try {
      const response = await fetch(`/api/tasks/${encodeURIComponent(task.id)}/check`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ answer }),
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

      {task.solution ? (
        <div className="rounded-3xl border border-white/[.08] bg-white/[.025]">
          <button
            type="button"
            aria-expanded={showSolution}
            aria-controls="solution-content"
            onClick={() => setShowSolution((visible) => !visible)}
            className="flex min-h-14 w-full items-center justify-between gap-4 px-5 text-left text-sm font-semibold text-violet-100 sm:px-7"
          >
            <span>{showSolution ? "Скрыть разбор" : "Открыть пошаговый разбор"}</span>
            <span className={`text-lg transition-transform ${showSolution ? "rotate-45" : ""}`} aria-hidden="true">＋</span>
          </button>
          <div id="solution-content" hidden={!showSolution} className="border-t border-white/[.07] px-5 py-5 sm:px-7 sm:py-6">
            <h2 className="text-base font-semibold text-white">Ход решения</h2>
            <p className="mt-3 whitespace-pre-line text-sm leading-7 text-slate-300">{task.solution}</p>
            {task.isDemo && <p className="mt-4 text-xs text-amber-200/80">Демонстрационное объяснение к синтетическому заданию.</p>}
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-white/[.07] bg-white/[.02] p-4 text-sm text-slate-400">
          Для этого задания разбор пока не опубликован. Попробуйте решить его самостоятельно и вернуться позже.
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
