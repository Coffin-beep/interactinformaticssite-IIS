"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { getSession, signIn } from "next-auth/react";
import { ArrowRight, LoaderCircle, UserRoundPlus, TriangleAlert } from "lucide-react";
import SpotlightCard from "@/components/reactbits/spotlight-card";
import { Button } from "@/components/ui/button";
import { EmbeddedAuthPrompt } from "@/components/auth/embedded-auth-prompt";
import { useAuthWindowMode } from "@/components/auth/use-auth-window-mode";
import { BCRYPT_MAX_PASSWORD_BYTES, isWithinBcryptPasswordLimit, PASSWORD_MIN_CHARACTERS } from "@/lib/auth/password-policy";

interface SignUpFormProps {
  storageMode: "database" | "local-json";
}

const inputClassName = "min-h-12 w-full rounded-xl border border-white/[.12] bg-ink px-4 text-sm text-white focus-visible:border-cyan-200/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300/40";

export function SignUpForm({ storageMode }: SignUpFormProps) {
  const { mode: windowMode, currentPath } = useAuthWindowMode("/auth/signup");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [registrationSaved, setRegistrationSaved] = useState(false);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    if (password !== confirmPassword) {
      setError("Пароли не совпадают.");
      return;
    }
    if (Array.from(password).length < PASSWORD_MIN_CHARACTERS) {
      setError(`Пароль должен содержать не менее ${PASSWORD_MIN_CHARACTERS} символов.`);
      return;
    }
    if (!isWithinBcryptPasswordLimit(password)) {
      setError(`Пароль должен занимать не более ${BCRYPT_MAX_PASSWORD_BYTES} байт в UTF-8.`);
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
      if (!result?.ok || result.error) {
        setRegistrationSaved(true);
        setError("Аккаунт создан, но автоматический вход не выполнен. Перейдите ко входу и используйте эти данные.");
        return;
      }

      const session = await getSession();
      if (!session?.user?.id) {
        setRegistrationSaved(true);
        setError("Аккаунт создан, но браузер не сохранил сессию. Откройте приложение отдельно и выполните вход.");
        return;
      }

      window.location.replace("/dashboard");
    } catch (signupError) {
      if (accountCreated) {
        setRegistrationSaved(true);
        setError("Аккаунт создан, но автоматический вход не завершился. Перейдите ко входу и используйте эти данные.");
        return;
      }
      setError(signupError instanceof Error ? signupError.message : "Не удалось создать аккаунт. Попробуйте позже.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main id="main-content" className="page-shell grid min-h-[calc(100vh-12rem)] place-items-center py-12">
      <SpotlightCard
        theme="dark"
        spotlightColor="#67e8f9"
        intensity={0.1}
        borderGlow={0.2}
        flare={false}
        className="w-full max-w-md border border-white/[.09] shadow-soft"
      >
        <section aria-labelledby="signup-title" className="relative z-[2] p-6 sm:p-8">
          <div className="grid size-11 place-items-center rounded-2xl border border-cyan-200/20 bg-cyan-200/[.08] text-cyan-100">
            <UserRoundPlus aria-hidden="true" className="size-5" />
          </div>
          <h1 id="signup-title" className="mt-5 text-2xl font-bold text-white">Создать аккаунт</h1>
          <p className="mt-2 text-sm leading-6 text-slate-400">Пароль хранится только в виде bcrypt-хеша. Новые аккаунты получают роль ученика.</p>
          {storageMode === "local-json" && (
            <div role="status" className="mt-4 rounded-xl border border-cyan-200/15 bg-cyan-200/[.04] p-3 text-sm leading-6 text-cyan-100">
              <strong className="font-semibold">Локальное хранилище:</strong> аккаунт записывается в JSON-файл сервера. Для нескольких инстансов или окружения без постоянного диска потребуется отдельное решение по хранению данных.
            </div>
          )}

          {windowMode === "embedded" ? (
            <EmbeddedAuthPrompt href={currentPath} />
          ) : windowMode === "checking" ? (
            <p role="status" className="mt-6 text-sm text-slate-400">Проверяем окно для безопасной регистрации…</p>
          ) : (
            <form onSubmit={submit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="signup-name" className="mb-2 block text-sm font-medium text-slate-300">Имя <span className="text-slate-500">(необязательно)</span></label>
              <input id="signup-name" name="name" type="text" value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" maxLength={80} className={inputClassName} />
            </div>
            <div>
              <label htmlFor="signup-email" className="mb-2 block text-sm font-medium text-slate-300">Email</label>
              <input id="signup-email" name="email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required maxLength={254} className={inputClassName} />
            </div>
            <div>
              <label htmlFor="signup-password" className="mb-2 block text-sm font-medium text-slate-300">Пароль</label>
              <input id="signup-password" name="password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" required minLength={PASSWORD_MIN_CHARACTERS} maxLength={BCRYPT_MAX_PASSWORD_BYTES} aria-describedby="signup-password-hint" className={inputClassName} />
              <p id="signup-password-hint" className="mt-2 text-xs text-slate-500">Не менее {PASSWORD_MIN_CHARACTERS} символов, не более {BCRYPT_MAX_PASSWORD_BYTES} байт в UTF-8.</p>
            </div>
            <div>
              <label htmlFor="signup-confirm-password" className="mb-2 block text-sm font-medium text-slate-300">Повторите пароль</label>
              <input id="signup-confirm-password" name="confirmPassword" type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} autoComplete="new-password" required maxLength={72} className={inputClassName} />
            </div>

            {error && <p role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200/15 bg-rose-200/[.04] p-3 text-sm text-rose-100"><TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />{error}</p>}

            <Button type="submit" size="lg" className="w-full" disabled={pending || !email.trim() || Array.from(password).length < PASSWORD_MIN_CHARACTERS || !confirmPassword}>
              {pending ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <ArrowRight aria-hidden="true" className="size-4" />}
              {pending ? "Создаём аккаунт…" : "Зарегистрироваться"}
            </Button>
            </form>
          )}

          {registrationSaved && (
            <p role="status" className="mt-4 text-center text-sm text-cyan-100">
              Аккаунт уже создан. <Link href="/auth/signin?registered=1" className="font-semibold text-cyan-200 underline underline-offset-4">Перейти ко входу</Link>
            </p>
          )}

          <p className="mt-6 text-center text-sm text-slate-400">Уже есть аккаунт? <Link href="/auth/signin" className="font-semibold text-cyan-200 hover:text-white">Войти</Link></p>
        </section>
      </SpotlightCard>
    </main>
  );
}
