import { cn } from "@/lib/utils";
import type { Difficulty } from "@/lib/tasks/types";

const labels: Record<Difficulty, string> = {
  easy: "Базовый",
  medium: "Средний",
  hard: "Продвинутый",
};

const styles: Record<Difficulty, string> = {
  easy: "border-emerald-300/20 bg-emerald-300/[.07] text-emerald-200",
  medium: "border-amber-300/20 bg-amber-300/[.07] text-amber-100",
  hard: "border-rose-300/20 bg-rose-300/[.07] text-rose-200",
};

export function DifficultyBadge({ difficulty, className }: { difficulty: Difficulty; className?: string }) {
  return (
    <span className={cn("inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold", styles[difficulty], className)}>
      {labels[difficulty]}
    </span>
  );
}
