import Link from "next/link";
import { ArrowUpRight, Hash } from "lucide-react";
import { SpotlightCard } from "@/components/reactbits/spotlight-card";
import { DifficultyBadge } from "@/components/tasks/difficulty-badge";
import type { PublicTask } from "@/lib/tasks/types";

export function TaskCard({ task }: { task: PublicTask }) {
  return (
    <SpotlightCard className="group flex h-full flex-col p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[.09] bg-white/[.035] px-3 py-1.5 text-xs font-bold text-slate-300">
          <Hash aria-hidden="true" className="size-3.5 text-violet-200" /> Задание {task.taskNumber}
        </span>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <DifficultyBadge difficulty={task.difficulty} />
          {task.isDemo && <span className="rounded-full border border-amber-200/20 bg-amber-200/[.07] px-2.5 py-1 text-[11px] font-semibold text-amber-100">Демо</span>}
        </div>
      </div>
      <div className="mt-4 min-h-6">
        {task.topic ? (
          <span className="text-xs font-medium text-cyan-200/90">{task.topic}</span>
        ) : (
          <span className="text-xs text-slate-400">Тема не указана</span>
        )}
      </div>
      <p className="mt-3 line-clamp-4 flex-1 whitespace-pre-line text-sm leading-6 text-slate-300">{task.condition}</p>
      <Link
        href={`/tasks/${encodeURIComponent(task.id)}`}
        aria-label={`Открыть задание ${task.taskNumber}${task.topic ? ` по теме ${task.topic}` : ""}`}
        className="mt-5 inline-flex min-h-11 items-center justify-between gap-3 rounded-xl border border-white/[.09] bg-white/[.035] px-4 text-sm font-semibold text-white transition hover:border-violet-200/35 hover:bg-violet-300/[.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
      >
        Решать задание
        <ArrowUpRight aria-hidden="true" className="size-4 text-violet-200 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
      </Link>
    </SpotlightCard>
  );
}
