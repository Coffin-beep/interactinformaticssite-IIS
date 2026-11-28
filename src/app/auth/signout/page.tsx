import type { Metadata } from "next";
import Link from "next/link";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { LogOut } from "lucide-react";
import { SignOutButton } from "@/components/auth/signout-button";
import { authOptions } from "@/lib/auth";

export const metadata: Metadata = { title: "Выход" };

export default async function SignOutPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/");

  return (
    <main id="main-content" className="page-shell grid min-h-[calc(100vh-12rem)] place-items-center py-12">
      <section aria-labelledby="signout-title" className="w-full max-w-md rounded-3xl border border-white/[.09] bg-panel/80 p-7 text-center sm:p-9">
        <LogOut aria-hidden="true" className="mx-auto size-8 text-violet-200" />
        <h1 id="signout-title" className="mt-4 text-2xl font-bold text-white">Выйти из аккаунта?</h1>
        <p className="mt-2 text-sm text-slate-400">Вы сможете войти снова в любое время.</p>
        <div className="mt-6 flex items-center justify-center gap-3">
          <SignOutButton />
          <Link href="/dashboard" className="inline-flex min-h-11 items-center rounded-xl px-4 text-sm font-semibold text-slate-300 hover:bg-white/[.05]">Отмена</Link>
        </div>
      </section>
    </main>
  );
}
