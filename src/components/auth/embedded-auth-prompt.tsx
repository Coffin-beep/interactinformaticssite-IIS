"use client";

import { ExternalLink } from "lucide-react";
import { buttonClassName } from "@/components/ui/button";

export function EmbeddedAuthPrompt({ href, context = "signin" }: { href: string; context?: "signin" | "signup" }) {
  const isSignIn = context === "signin";

  return (
    <div role="status" className="mt-6 rounded-2xl border border-amber-200/20 bg-amber-200/[.05] p-4 text-sm leading-6 text-amber-50">
      <p className="font-semibold">
        {isSignIn ? "Чтобы войти, открой приложение отдельно" : "После регистрации открой страницу отдельно"}
      </p>
      <p className="mt-1 text-amber-50/75">
        {isSignIn
          ? "Встроенный предпросмотр не сохраняет cookie сессии. Открой страницу входа в новой вкладке и войди там."
          : "Регистрация здесь сохраняется, но для входа после неё открой страницу в новой вкладке. Встроенный предпросмотр не сохраняет cookie сессии."}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <a href={href} target="_blank" rel="noopener noreferrer" className={buttonClassName({ size: "sm" })}>
          {isSignIn ? "Открыть вход в новой вкладке" : "Открыть регистрацию в новой вкладке"}
          <ExternalLink aria-hidden="true" className="size-4" />
        </a>
        <a href={href} target="_top" className={buttonClassName({ variant: "secondary", size: "sm" })}>
          Открыть вместо предпросмотра <ExternalLink aria-hidden="true" className="size-4" />
        </a>
      </div>
    </div>
  );
}
