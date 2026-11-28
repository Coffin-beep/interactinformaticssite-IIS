"use client";

import { useEffect } from "react";
import Link from "next/link";
import { RefreshCw, TriangleAlert } from "lucide-react";
import { buttonClassName } from "@/components/ui/button";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("Unhandled route error:", error);
  }, [error]);

  return (
    <main id="main-content" className="page-shell grid min-h-[65vh] place-items-center py-16">
      <section className="max-w-lg rounded-3xl border border-rose-300/20 bg-rose-300/[.04] p-8 text-center">
        <TriangleAlert aria-hidden="true" className="mx-auto size-9 text-rose-200" />
        <h1 className="mt-5 text-2xl font-bold">Что-то пошло не так</h1>
        <p className="mt-2 text-sm leading-6 text-slate-400">Страница не загрузилась. Попробуйте ещё раз или вернитесь в каталог.</p>
        <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
          <button onClick={reset} className={buttonClassName({ size: "sm" })}>
            <RefreshCw aria-hidden="true" className="size-4" /> Повторить
          </button>
          <Link href="/tasks" className={buttonClassName({ variant: "secondary", size: "sm" })}>К заданиям</Link>
        </div>
      </section>
    </main>
  );
}
