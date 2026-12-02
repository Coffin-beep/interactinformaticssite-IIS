import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import SpotlightCard from "@/components/reactbits/spotlight-card";
import { DifficultyBadge } from "@/components/tasks/difficulty-badge";
import { TaskStatement } from "@/components/tasks/task-statement";
import type { PublicTask } from "@/lib/tasks/types";

export function TaskCard({ task }: { task: PublicTask }) {
  return (
    <SpotlightCard
      className="group flex h-full min-h-[310px] flex-col rounded-[1.65rem] border border-white/[.08] p-5 sm:p-6"
      spotlightColor={task.isDemo ? "#fcd34d" : "#67e8f9"}
      intensity={0.14}
      borderGlow={0.42}
      proximity={48}
      softness={0.76}
      theme="dark"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl border border-violet-200/15 bg-gradient-to-br from-violet-300/[.14] to-cyan-300/[.07] text-base font-black tracking-tight text-violet-100 shadow-[inset_0_1px_0_rgba(255,255,255,.08)]">
            {String(task.taskNumber).padStart(2, "0")}
          </span>
          <span>
            <span className="block text-[10px] font-bold uppercase tracking-[.16em] text-slate-500">Задание ЕГЭ</span>
            <span className="mt-1 block text-sm font-semibold text-slate-100">Номер {task.taskNumber}</span>
            {task.catalogNumber !== null && (
              <span className="mt-1 block text-[10px] font-medium text-slate-500">
                Внутренний №{task.catalogNumber}
              </span>
            )}
          </span>
        </div>
        <div className="flex flex-col items-end gap-2">
          <DifficultyBadge difficulty={task.difficulty} />
          {task.isOriginal && <span className="rounded-full border border-cyan-200/20 bg-cyan-200/[.07] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[.08em] text-cyan-100">Авторское</span>}
          {task.isDemo && <span className="rounded-full border border-amber-200/20 bg-amber-200/[.07] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[.08em] text-amber-100">Демо</span>}
        </div>
      </div>

      <div className="mt-5 min-h-6">
        {task.topic ? (
          <span className="inline-flex max-w-full items-center rounded-full border border-cyan-200/15 bg-cyan-200/[.055] px-3 py-1.5 text-xs font-medium text-cyan-100/90">
            <span className="truncate">{task.topic}</span>
          </span>
        ) : (
          <span className="text-xs text-slate-400">Тема не указана</span>
        )}
      </div>

      <TaskStatement condition={task.condition} preview className="mt-3 max-h-24 flex-1 overflow-hidden text-sm leading-6 text-slate-300" />

      <Link
        href={`/tasks/${encodeURIComponent(task.id)}`}
        aria-label={
          `Открыть задание ЕГЭ ${task.taskNumber}${task.catalogNumber !== null ? `, внутренний номер ${task.catalogNumber}` : ""}${task.topic ? ` по теме ${task.topic}` : ""}`
        }
        className="mt-5 inline-flex min-h-11 items-center justify-between gap-3 rounded-xl border border-white/[.09] bg-slate-950/25 px-4 text-sm font-semibold text-white transition hover:border-cyan-100/25 hover:bg-cyan-100/[.07] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
      >
        Решать задание
        <ArrowUpRight aria-hidden="true" className="size-4 text-cyan-100 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
      </Link>
    </SpotlightCard>
  );
}
