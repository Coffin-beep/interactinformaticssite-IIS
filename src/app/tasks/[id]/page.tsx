import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, FileText, Hash, Sparkles } from "lucide-react";
import { DifficultyBadge } from "@/components/tasks/difficulty-badge";
import { TaskPracticePanel } from "@/components/tasks/task-practice-panel";
import { TaskStatement } from "@/components/tasks/task-statement";
import SpotlightCard from "@/components/reactbits/spotlight-card";
import { getPublicTaskById, listTasks } from "@/lib/tasks/service";

export const dynamic = "force-dynamic";

type TaskRouteProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ homeworkAssignmentId?: string | string[] }>;
};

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

export default async function TaskDetailPage({ params, searchParams }: TaskRouteProps) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const taskId = normalizeTaskId(id);
  const homeworkAssignmentId = typeof query.homeworkAssignmentId === "string" && query.homeworkAssignmentId.length <= 200
    ? query.homeworkAssignmentId
    : undefined;
  const task = await getPublicTaskById(taskId);
  if (!task) notFound();

  const related = await listTasks({ topic: task.topic ?? undefined, page: 1, limit: 50 });
  const sameTopicIds = related.tasks.map((item) => item.id);

  return (
    <main id="main-content" className="relative isolate overflow-hidden">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-[radial-gradient(ellipse_at_50%_0%,rgba(124,58,237,0.16),transparent_66%)]" />
      <div className="page-shell relative z-10 pb-16 pt-8 sm:pb-24 sm:pt-12">
        <Link href="/tasks" className="group inline-flex min-h-10 items-center gap-2 rounded-lg text-sm font-medium text-slate-400 transition hover:text-cyan-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300">
          <ArrowLeft aria-hidden="true" className="size-4 transition-transform group-hover:-translate-x-0.5" /> Каталог заданий
        </Link>

        <article className="mx-auto mt-8 max-w-4xl">
          <header className="mb-7">
            <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[.18em] text-cyan-200">
              <Sparkles aria-hidden="true" className="size-4" /> Практика · ЕГЭ по информатике
            </p>
            <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h1 className="text-3xl font-bold tracking-[-.04em] text-white sm:text-4xl">Задание {task.taskNumber}</h1>
                <p className="mt-2 max-w-xl text-sm leading-6 text-slate-400">Сначала попробуйте решить самостоятельно — проверка и разбор помогут закрепить ход решения.</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[.09] bg-white/[.035] px-3 py-1.5 text-xs font-bold text-slate-300">
                  <Hash aria-hidden="true" className="size-3.5 text-violet-200" /> ЕГЭ № {task.taskNumber}
                </span>
                {task.catalogNumber !== null && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-200/15 bg-violet-200/[.06] px-3 py-1.5 text-xs font-medium text-violet-100">
                    <Hash aria-hidden="true" className="size-3.5" /> Внутренний № {task.catalogNumber}
                  </span>
                )}
                <DifficultyBadge difficulty={task.difficulty} />
                {task.topic && <span className="rounded-full border border-cyan-200/15 bg-cyan-200/[.06] px-3 py-1.5 text-xs font-medium text-cyan-100">{task.topic}</span>}
              </div>
            </div>
            {task.isOriginal && <p className="mt-4 inline-flex rounded-full border border-cyan-200/15 bg-cyan-200/[.05] px-3 py-1.5 text-xs text-cyan-100/90">Авторское тренировочное задание. Не является официальным заданием ЕГЭ.</p>}
            {task.isDemo && <p className="mt-4 inline-flex rounded-full border border-amber-200/15 bg-amber-200/[.05] px-3 py-1.5 text-xs text-amber-100/90">Демонстрационное синтетическое задание из локального scraper JSON.</p>}
          </header>

          <SpotlightCard
            className="rounded-[1.75rem] border border-white/[.08] p-5 sm:p-8"
            spotlightColor="#a78bfa"
            intensity={0.12}
            borderGlow={0.38}
            proximity={54}
            theme="dark"
          >
            <div className="relative z-10 flex items-center gap-3 border-b border-white/[.08] pb-4">
              <span className="grid size-10 place-items-center rounded-xl border border-violet-200/15 bg-violet-300/[.08] text-violet-100">
                <FileText aria-hidden="true" className="size-4" />
              </span>
              <div>
                <h2 className="text-xs font-bold uppercase tracking-[.17em] text-slate-300">Условие задания</h2>
                <p className="mt-1 text-xs text-slate-500">Внимательно прочитайте вводные данные</p>
              </div>
            </div>
            <TaskStatement condition={task.condition} className="relative z-10 mt-5 text-base leading-8 text-slate-100 sm:text-lg" />
            {task.imageUrl && (
              <figure className="relative z-10 mt-6 overflow-hidden rounded-2xl border border-white/[.08] bg-slate-950/40 p-3 sm:p-5">
                <img
                  src={task.imageUrl}
                  alt={`Иллюстрация к заданию ЕГЭ №${task.taskNumber}`}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="mx-auto max-h-[38rem] w-auto max-w-full rounded-xl object-contain"
                />
                <figcaption className="mt-3 text-center text-xs text-slate-500">Иллюстрация к условию задания</figcaption>
              </figure>
            )}
          </SpotlightCard>

          <div className="mt-5">
            <TaskPracticePanel task={task} sameTopicIds={sameTopicIds} homeworkAssignmentId={homeworkAssignmentId} />
          </div>
        </article>
      </div>
    </main>
  );
}
