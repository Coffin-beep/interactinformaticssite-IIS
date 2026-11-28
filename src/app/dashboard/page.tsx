import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { BarChart3, LogOut } from "lucide-react";
import { DashboardClient } from "@/components/dashboard/dashboard-client";
import { buttonClassName } from "@/components/ui/button";
import { getAuthenticatedUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Мой прогресс",
  description: "Статистика подготовки, прогресс по темам и история решений заданий ЕГЭ по информатике.",
};

export default async function DashboardPage() {
  const user = await getAuthenticatedUser();
  if (!user) redirect("/auth/signin?callbackUrl=%2Fdashboard");
  const displayName = user.name?.trim() || user.email || "ученик";

  return (
    <main id="main-content" className="page-shell pb-16 pt-10 sm:pb-24 sm:pt-14">
      <header className="mb-8 flex flex-col gap-4 sm:mb-10 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[.18em] text-cyan-200">
            <BarChart3 aria-hidden="true" className="size-4" /> Личный кабинет
          </p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight text-white sm:text-4xl">Ваш прогресс</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">Здравствуйте, {displayName}. Здесь собраны ваши результаты, попытки и домашние задания.</p>
        </div>
        <Link href="/auth/signout" className={buttonClassName({ variant: "secondary", size: "md" })}><LogOut aria-hidden="true" className="size-4" /> Выйти</Link>
      </header>
      <DashboardClient />
    </main>
  );
}
