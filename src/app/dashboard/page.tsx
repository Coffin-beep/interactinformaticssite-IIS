import type { Metadata } from "next";
import { BarChart3 } from "lucide-react";
import { DashboardClient } from "@/components/dashboard/dashboard-client";

export const metadata: Metadata = {
  title: "Мой прогресс",
  description: "Статистика подготовки, прогресс по темам и история решений заданий ЕГЭ по информатике.",
};

export default function DashboardPage() {
  return (
    <main id="main-content" className="page-shell pb-16 pt-10 sm:pb-24 sm:pt-14">
      <header className="mb-8 flex flex-col gap-4 sm:mb-10 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[.18em] text-cyan-200">
            <BarChart3 aria-hidden="true" className="size-4" /> Личный кабинет
          </p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight text-white sm:text-4xl">Ваш прогресс</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">Следите за темпом подготовки, отмечайте сильные темы и возвращайтесь к задачам, которые требуют ещё одной попытки.</p>
        </div>
      </header>
      <DashboardClient />
    </main>
  );
}
