import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Hash } from "lucide-react";
import { DifficultyBadge } from "@/components/tasks/difficulty-badge";
import { TaskPracticePanel } from "@/components/tasks/task-practice-panel";
import { getPublicTaskById, listTasks } from "@/lib/tasks/service";

export const dynamic = "force-dynamic";

type TaskRouteProps = { params: Promise<{ id: string }> };

function normalizeTaskId(id: string): string {
  try {
    return decodeURIComponent(id);
  } catch {
    return id;
  }
}

export async function generateMetadata({ params }: TaskRouteProps): Promise<Metadata> {
  const { id } = await params;
  const task = await getPublicTaskById(normalizeTaskId(id));
  return {
    title: task ? `Задание ${task.taskNumber}${task.topic ? ` — ${task.topic}` : ""}` : "Задание не найдено",
    description: task ? `Практика ЕГЭ по информатике: задание ${task.taskNumber}${task.topic ? ` по теме ${task.topic}` : ""}.` : "Условие и проверка задания.",
  };
}

export default async function TaskDetailPage({ params }: TaskRouteProps) {
  const { id } = await params;
  const taskId = normalizeTaskId(id);
  const task = await getPublicTaskById(taskId);
  if (!task) notFound();

  const related = await listTasks({ topic: task.topic ?? undefined, page: 1, limit: 50 });
  const sameTopicIds = related.tasks.map((item) => item.id);

  return (
    <main id="main-content" className="page-shell pb-16 pt-8 sm:pb-24 sm:pt-12">
      <Link href="/tasks" className="inline-flex min-h-10 items-center gap-2 rounded-lg text-sm font-medium text-slate-400 transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300">
        <ArrowLeft aria-hidden="true" className="size-4" /> Каталог заданий
      </Link>

      <article className="mx-auto mt-7 max-w-3xl">
        <header className="mb-7">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[.09] bg-white/[.035] px-3 py-1.5 text-xs font-bold text-slate-300">
              <Hash aria-hidden="true" className="size-3.5 text-violet-200" /> Задание {task.taskNumber}
            </span>
            <DifficultyBadge difficulty={task.difficulty} />
            {task.topic && <span className="rounded-full border border-cyan-200/15 bg-cyan-200/[.06] px-3 py-1.5 text-xs font-medium text-cyan-100">{task.topic}</span>}
          </div>
          <h1 className="mt-5 text-3xl font-bold tracking-tight text-white sm:text-4xl">Решите задание</h1>
          {task.isDemo && <p className="mt-2 text-xs text-amber-200/80">Демонстрационное синтетическое задание из локального scraper JSON.</p>}
        </header>

        <section aria-labelledby="condition-heading" className="rounded-3xl border border-white/[.08] bg-gradient-to-br from-panelSoft/85 to-panel/80 p-5 shadow-soft sm:p-8">
          <h2 id="condition-heading" className="text-xs font-bold uppercase tracking-[.17em] text-slate-400">Условие</h2>
          <p className="mt-4 whitespace-pre-line text-base leading-8 text-slate-100 sm:text-lg">{task.condition}</p>
        </section>

        <div className="mt-5">
          <TaskPracticePanel task={task} sameTopicIds={sameTopicIds} />
        </div>
      </article>
    </main>
  );
}
