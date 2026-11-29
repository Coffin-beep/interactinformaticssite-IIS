import type { Metadata } from "next";
import type { CSSProperties, ReactNode } from "react";
import { cookies } from "next/headers";
import { SiteHeader } from "@/components/layout/site-header";
import { getSiteThemeVariables, parseSiteTheme } from "@/lib/site-theme";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Инфо / 27 — подготовка к ЕГЭ по информатике",
    template: "%s | Инфо / 27",
  },
  description: "Интерактивный тренажёр ЕГЭ по информатике: задачи, мгновенная проверка и пошаговые разборы.",
};

export default async function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  const cookieStore = await cookies();
  const theme = parseSiteTheme(cookieStore.get("site-theme")?.value);
  const themeVariables = getSiteThemeVariables(theme) as CSSProperties;

  return (
    <html lang="ru" data-scroll-behavior="smooth" data-site-theme={theme} style={themeVariables}>
      <body className="min-h-screen bg-ink text-slate-50 antialiased">
        <a href="#main-content" className="sr-only z-50 rounded-lg bg-cyan-200 px-4 py-2 text-slate-950 focus:not-sr-only focus:fixed focus:left-4 focus:top-4">
          Перейти к содержимому
        </a>
        <SiteHeader theme={theme} />
        {children}
        <footer className="mt-16 border-t border-white/[.07] py-7">
          <div className="page-shell flex flex-col gap-2 text-xs text-slate-400 sm:flex-row sm:items-center sm:justify-between">
            <p>Инфо / 27 · учебный прототип для подготовки к ЕГЭ</p>
            <p>Проверяйте источники и решения; демонстрационные задания отмечены отдельно.</p>
          </div>
        </footer>
      </body>
    </html>
  );
}
