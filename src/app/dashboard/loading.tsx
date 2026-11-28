import { Skeleton } from "@/components/ui/skeleton";

export default function DashboardLoading() {
  return (
    <main className="page-shell py-10" aria-label="Загрузка кабинета">
      <Skeleton className="h-9 w-56" />
      <Skeleton className="mt-3 h-4 w-[32rem] max-w-full" />
      <div className="mt-8 grid gap-4 sm:grid-cols-3">{Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-36 rounded-3xl" />)}</div>
      <div className="mt-7 grid gap-5 lg:grid-cols-[1.2fr_.8fr]"><Skeleton className="h-80 rounded-3xl" /><Skeleton className="h-80 rounded-3xl" /></div>
    </main>
  );
}
