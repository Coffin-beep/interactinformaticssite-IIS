import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, TriangleAlert } from "lucide-react";
import { buttonClassName } from "@/components/ui/button";

export const metadata: Metadata = { title: "Ошибка входа" };

export default function AuthErrorPage() {
  return (
    <main id="main-content" className="page-shell grid min-h-[calc(100vh-12rem)] place-items-center py-12">
      <section aria-labelledby="auth-error-title" className="w-full max-w-lg rounded-3xl border border-rose-200/15 bg-panel/80 p-7 text-center sm:p-9">
        <TriangleAlert aria-hidden="true" className="mx-auto size-9 text-rose-200" />
        <h1 id="auth-error-title" className="mt-4 text-2xl font-bold text-white">Не удалось выполнить вход</h1>
        <p className="mt-2 text-sm leading-6 text-slate-400">Проверьте данные и подключение к сервису. Если проблема повторяется, обратитесь к администратору сайта.</p>
        <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
          <Link href="/auth/signin" className={buttonClassName({ size: "md" })}><ArrowLeft aria-hidden="true" className="size-4" />Ко входу</Link>
          <Link href="/" className="inline-flex min-h-11 items-center justify-center rounded-xl px-5 text-sm font-semibold text-slate-300 hover:bg-white/[.05]">На главную</Link>
        </div>
      </section>
    </main>
  );
}
