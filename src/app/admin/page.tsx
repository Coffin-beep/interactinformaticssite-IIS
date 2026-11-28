import type { Metadata } from "next";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";

export const metadata: Metadata = { title: "Панель администратора" };

export default function AdminPage() {
  return (
    <main id="main-content" className="page-shell min-h-[55vh] py-12">
      <section className="max-w-3xl rounded-3xl border border-white/[.08] bg-panel/70 p-6 sm:p-8">
        <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[.18em] text-violet-200"><ShieldCheck aria-hidden="true" className="size-4" /> Доступ администратора</p>
        <h1 className="mt-3 text-3xl font-bold text-white">Панель администратора</h1>
        <p className="mt-3 text-sm leading-6 text-slate-400">Этот раздел доступен только аккаунтам с ролью администратора. Операции импорта и редактирования разборов дополнительно защищены серверным секретом.</p>
        <Link href="/tasks" className="mt-6 inline-flex min-h-11 items-center rounded-xl border border-white/[.1] px-4 text-sm font-semibold text-cyan-100 hover:bg-white/[.05]">Открыть каталог заданий</Link>
      </section>
    </main>
  );
}
