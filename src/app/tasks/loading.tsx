import { Skeleton } from "@/components/ui/skeleton";
import { TaskCardSkeleton } from "@/components/tasks/task-card-skeleton";

export default function TasksLoading() {
  return (
    <main className="page-shell py-10" aria-label="Загрузка каталога">
      <Skeleton className="h-9 w-64" />
      <Skeleton className="mt-3 h-4 w-[26rem] max-w-full" />
      <Skeleton className="mt-7 h-28 rounded-3xl" />
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, index) => <TaskCardSkeleton key={index} />)}
      </div>
    </main>
  );
}
