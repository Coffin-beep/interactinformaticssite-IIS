import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <main className="page-shell py-12" aria-label="Загрузка страницы">
      <Skeleton className="h-8 w-52" />
      <Skeleton className="mt-5 h-4 w-80 max-w-full" />
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, index) => <Skeleton key={index} className="h-52 rounded-3xl" />)}
      </div>
    </main>
  );
}
