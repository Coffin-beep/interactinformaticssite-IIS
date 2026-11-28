import Link from "next/link";
import { SearchX } from "lucide-react";
import { buttonClassName } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main id="main-content" className="page-shell grid min-h-[65vh] place-items-center py-16">
      <section className="text-center">
        <SearchX aria-hidden="true" className="mx-auto size-10 text-violet-200" />
        <p className="mt-5 text-sm font-bold uppercase tracking-[.18em] text-violet-200">404 · не найдено</p>
        <h1 className="mt-3 text-3xl font-bold">Такого задания нет</h1>
        <p className="mt-3 text-sm text-slate-400">Возможно, ссылка устарела или задание было скрыто.</p>
        <Link href="/tasks" className={`${buttonClassName({ size: "md" })} mt-7`}>Вернуться в каталог</Link>
      </section>
    </main>
  );
}
