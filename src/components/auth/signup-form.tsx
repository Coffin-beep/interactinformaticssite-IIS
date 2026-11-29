"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { ArrowRight, LoaderCircle, UserRoundPlus, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

interface SignUpFormProps {
  databaseConfigured: boolean;
}

export function SignUpForm({ databaseConfigured }: SignUpFormProps) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    if (password !== confirmPassword) {
      setError("Пароли не совпадают.");
      return;
    }
    if (new TextEncoder().encode(password).length > 72) {
      setError("Пароль должен занимать не более 72 байт.");
      return;
    }

    setPending(true);
    setError(null);
    let accountCreated = false;
    try {
      const response = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ name: name.trim() || undefined, email, password }),
      });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message = payload && typeof payload === "object" && "error" in payload ? String(payload.error) : "Не удалось создать аккаунт.";
        throw new Error(message);
      }
      accountCreated = true;

      const result = await signIn("credentials", { email, password, redirect: false, callbackUrl: "/dashboard" });
      if (!result || result.error) {
        router.replace("/auth/signin?registered=1");
        router.refresh();
        return;
      }
      router.replace(result.url ?? "/dashboard");
      router.refresh();
    } catch (signupError) {
      if (accountCreated) {
        router.replace("/auth/signin?registered=1");
        router.refresh();
        return;
      }
      setError(signupError instanceof Error ? signupError.message : "Не удалось создать аккаунт. Попробуйте позже.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main id="main-content" className="page-shell grid min-h-[calc(100vh-12rem)] place-items-center py-12">
      <section aria-labelledby="signup-title" className="w-full max-w-md rounded-3xl border border-white/[.09] bg-panel/80 p-6 shadow-soft sm:p-8">
        <div className="grid size-11 place-items-center rounded-2xl border border-cyan-200/20 bg-cyan-200/[.08] text-cyan-100">
          <UserRoundPlus aria-hidden="true" className="size-5" />
        </div>
        <h1 id="signup-title" className="mt-5 text-2xl font-bold text-white">Создать аккаунт</h1>
        <p className="mt-2 text-sm leading-6 text-slate-400">Пароль хранится только в виде bcrypt-хеша. Новые аккаунты получают роль ученика.</p>
        {!databaseConfigured && (
          <div role="status" className="mt-4 flex items-start gap-2 rounded-xl border border-amber-200/15 bg-amber-200/[.04] p-3 text-sm leading-6 text-amber-100">
            <TriangleAlert aria-hidden="true" className="mt-1 size-4 shrink-0" />
            <p><strong className="font-semibold">Регистрация временно недоступна:</strong> PostgreSQL не настроен. Каталог и проверка заданий доступны без аккаунта.</p>
          </div>
        )}

        <form onSubmit={submit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="signup-name" className="mb-2 block text-sm font-medium text-slate-200">Имя <span className="text-slate-500">(необязательно)</span></label>
            <input id="signup-name" name="name" type="text" value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" maxLength={80} className="min-h-12 w-full rounded-xl border border-white/[.12] bg-ink px-4 text-sm text-white" />
          </div>
          <div>
            <label htmlFor="signup-email" className="mb-2 block text-sm font-medium text-slate-200">Email</label>
            <input id="signup-email" name="email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required maxLength={254} className="min-h-12 w-full rounded-xl border border-white/[.12] bg-ink px-4 text-sm text-white" />
          </div>
          <div>
            <label htmlFor="signup-password" className="mb-2 block text-sm font-medium text-slate-200">Пароль</label>
            <input id="signup-password" name="password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" required minLength={12} maxLength={72} aria-describedby="signup-password-hint" className="min-h-12 w-full rounded-xl border border-white/[.12] bg-ink px-4 text-sm text-white" />
            <p id="signup-password-hint" className="mt-2 text-xs text-slate-500">Не менее 12 символов, не более 72 байт.</p>
          </div>
          <div>
            <label htmlFor="signup-confirm-password" className="mb-2 block text-sm font-medium text-slate-200">Повторите пароль</label>
            <input id="signup-confirm-password" name="confirmPassword" type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} autoComplete="new-password" required maxLength={72} className="min-h-12 w-full rounded-xl border border-white/[.12] bg-ink px-4 text-sm text-white" />
          </div>

          {error && <p role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200/15 bg-rose-200/[.04] p-3 text-sm text-rose-100"><TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />{error}</p>}

          <Button type="submit" size="lg" className="w-full" disabled={!databaseConfigured || pending || !email.trim() || password.length < 12 || !confirmPassword}>
            {pending ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <ArrowRight aria-hidden="true" className="size-4" />}
            {pending ? "Создаём аккаунт…" : "Зарегистрироваться"}
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-400">Уже есть аккаунт? <Link href="/auth/signin" className="font-semibold text-cyan-200 hover:text-white">Войти</Link></p>
      </section>
    </main>
  );
}
