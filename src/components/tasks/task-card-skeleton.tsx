import { Skeleton } from "@/components/ui/skeleton";

export function TaskCardSkeleton() {
  return (
    <article aria-hidden="true" className="rounded-3xl border border-white/[.07] bg-panel p-5 sm:p-6">
      <div className="flex justify-between gap-3">
        <Skeleton className="h-7 w-28" />
        <Skeleton className="h-7 w-20 rounded-full" />
      </div>
      <Skeleton className="mt-5 h-4 w-36" />
      <Skeleton className="mt-4 h-4 w-full" />
      <Skeleton className="mt-2 h-4 w-[88%]" />
      <Skeleton className="mt-2 h-4 w-[70%]" />
      <Skeleton className="mt-6 h-11 w-full" />
    </article>
  );
}
