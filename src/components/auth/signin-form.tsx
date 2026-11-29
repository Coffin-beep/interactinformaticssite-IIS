"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { getSession, signIn } from "next-auth/react";
import { ArrowRight, LoaderCircle, LockKeyhole, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmbeddedAuthPrompt } from "@/components/auth/embedded-auth-prompt";
import { useAuthWindowMode } from "@/components/auth/use-auth-window-mode";
import { BCRYPT_MAX_PASSWORD_BYTES, isWithinBcryptPasswordLimit } from "@/lib/auth/password-policy";

export function SignInForm({ callbackUrl = "/dashboard", registered = false }: { callbackUrl?: string; registered?: boolean }) {
  const { mode: windowMode, currentPath } = useAuthWindowMode("/auth/signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    if (!isWithinBcryptPasswordLimit(password)) {
      setError(`Пароль превышает ограничение bcrypt: не более ${BCRYPT_MAX_PASSWORD_BYTES} байт в UTF-8.`);
      return;
    }
    setPending(true);
    setError(null);
    try {
      const result = await signIn("credentials", {
        email,
        password,
        redirect: false,
        callbackUrl,
      });
      if (!result || !result.ok || result.error) {
        setError(result?.error === "CredentialsSignin"
          ? "Неверный email или пароль. Проверьте данные и попробуйте ещё раз."
          : "Не удалось выполнить вход. Попробуйте ещё раз.");
        return;
      }
      const session = await getSession();
      if (!session?.user?.id) {
        setError("Войти не удалось: сессия не сохранилась. Попробуйте ещё раз или обратитесь к администратору.");
        return;
      }

      // Let the browser make a fresh request with the session cookie returned by NextAuth.
      // This avoids racing an App Router refresh against the credentials callback response.
      window.location.assign(callbackUrl);
    } catch {
      setError("Сервис входа временно недоступен. Попробуйте позже.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main id="main-content" className="page-shell grid min-h-[calc(100vh-12rem)] place-items-center py-12">
      <section aria-labelledby="signin-title" className="w-full max-w-md rounded-3xl border border-white/[.09] bg-panel/80 p-6 shadow-soft sm:p-8">
        <div className="grid size-11 place-items-center rounded-2xl border border-violet-200/20 bg-violet-200/[.08] text-violet-100">
          <LockKeyhole aria-hidden="true" className="size-5" />
        </div>
        <h1 id="signin-title" className="mt-5 text-2xl font-bold text-white">Войти в аккаунт</h1>
        <p className="mt-2 text-sm leading-6 text-slate-400">Войдите, чтобы открыть личный кабинет и сохранять прогресс подготовки.</p>
        {registered && <p role="status" className="mt-4 rounded-xl border border-emerald-200/15 bg-emerald-200/[.04] p-3 text-sm text-emerald-100">Аккаунт создан. Теперь войдите с указанным email и паролем.</p>}

        {windowMode === "embedded" ? (
          <EmbeddedAuthPrompt href={currentPath} />
        ) : windowMode === "checking" ? (
          <p role="status" className="mt-6 text-sm text-slate-400">Проверяем окно для безопасного входа…</p>
        ) : (
          <form onSubmit={submit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="signin-email" className="mb-2 block text-sm font-medium text-slate-200">Email</label>
              <input id="signin-email" name="email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required maxLength={254} className="min-h-12 w-full rounded-xl border border-white/[.12] bg-ink px-4 text-sm text-white placeholder:text-slate-500" />
            </div>
            <div>
              <label htmlFor="signin-password" className="mb-2 block text-sm font-medium text-slate-200">Пароль</label>
              <input id="signin-password" name="password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" required maxLength={BCRYPT_MAX_PASSWORD_BYTES} aria-describedby="signin-password-hint" className="min-h-12 w-full rounded-xl border border-white/[.12] bg-ink px-4 text-sm text-white placeholder:text-slate-500" />
              <p id="signin-password-hint" className="mt-2 text-xs text-slate-500">Ограничение bcrypt: {BCRYPT_MAX_PASSWORD_BYTES} байт в UTF-8.</p>
            </div>

            {error && <p role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200/15 bg-rose-200/[.04] p-3 text-sm text-rose-100"><TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />{error}</p>}

            <Button type="submit" size="lg" className="w-full" disabled={pending || !email.trim() || !password}>
              {pending ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <ArrowRight aria-hidden="true" className="size-4" />}
              {pending ? "Входим…" : "Войти"}
            </Button>
          </form>
        )}

        <p className="mt-6 text-center text-sm text-slate-400">Нет аккаунта? <Link href="/auth/signup" className="font-semibold text-cyan-200 hover:text-white">Зарегистрироваться</Link></p>
      </section>
    </main>
  );
}
