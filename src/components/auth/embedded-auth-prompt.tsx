"use client";

import { ExternalLink } from "lucide-react";
import { buttonClassName } from "@/components/ui/button";

export function EmbeddedAuthPrompt({ href }: { href: string }) {
  return (
    <div role="status" className="mt-6 rounded-2xl border border-amber-200/20 bg-amber-200/[.05] p-4 text-sm leading-6 text-amber-50">
      <p className="font-semibold">Для надёжного входа откройте приложение отдельно</p>
      <p className="mt-1 text-amber-50/75">
        Встроенный предпросмотр может блокировать cookies сессии. Откройте эту страницу в полном окне браузера и повторите действие.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <a href={href} target="_top" className={buttonClassName({ size: "sm" })}>
          Открыть приложение <ExternalLink aria-hidden="true" className="size-4" />
        </a>
        <a href={href} target="_blank" rel="noopener noreferrer" className={buttonClassName({ variant: "secondary", size: "sm" })}>
          Открыть в новой вкладке <ExternalLink aria-hidden="true" className="size-4" />
        </a>
      </div>
    </div>
  );
}
