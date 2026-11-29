"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Palette } from "lucide-react";
import { createSiteThemeCookie, parseSiteTheme, SITE_THEMES, type SiteTheme } from "@/lib/site-theme";

function applyTheme(theme: SiteTheme) {
  const root = document.documentElement;
  const selectedTheme = SITE_THEMES.find((item) => item.id === theme) ?? SITE_THEMES[0];
  Object.entries(selectedTheme.variables).forEach(([name, value]) => root.style.setProperty(name, value));
  root.dataset.siteTheme = theme;
}

function persistTheme(theme: SiteTheme) {
  try {
    window.localStorage.setItem("site-theme", theme);
  } catch {
    // Storage may be disabled in private browsing; the cookie below remains the SSR source.
  }
  try {
    document.cookie = createSiteThemeCookie(theme, window.location.protocol === "https:");
  } catch {
    // Browsers that deny third-party cookies still retain the localStorage copy when available.
  }
}

export function ThemeSwitcher({ initialTheme }: { initialTheme: SiteTheme }) {
  const [activeTheme, setActiveTheme] = useState<SiteTheme>(initialTheme);
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let storedTheme: string | null = null;
    try {
      storedTheme = window.localStorage.getItem("site-theme");
    } catch {
      // Fall back to the server-rendered cookie theme when localStorage is unavailable.
    }

    const theme = storedTheme ? parseSiteTheme(storedTheme) : initialTheme;
    setActiveTheme(theme);
    applyTheme(theme);
    if (storedTheme && theme !== initialTheme) persistTheme(theme);
  }, [initialTheme]);

  useEffect(() => {
    if (!open) return;

    function onPointerDown(event: PointerEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  function chooseTheme(theme: SiteTheme) {
    setActiveTheme(theme);
    applyTheme(theme);
    persistTheme(theme);
    setOpen(false);
    triggerRef.current?.focus();
  }

  const activeName = SITE_THEMES.find((theme) => theme.id === activeTheme)?.name ?? "Сияние";

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-label={`Тема оформления: ${activeName}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls="site-theme-options"
        title="Выбрать тему оформления"
        onClick={() => setOpen((current) => !current)}
        className="inline-flex size-10 items-center justify-center rounded-xl border border-white/[.08] text-slate-300 transition hover:border-accent/35 hover:bg-white/[.06] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <Palette aria-hidden="true" className="size-[18px]" />
        <span className="sr-only">Оформление сайта</span>
      </button>

      <section
        id="site-theme-options"
        role="dialog"
        aria-labelledby="site-theme-title"
        hidden={!open}
        className="absolute right-0 top-full z-50 mt-3 w-[min(21rem,calc(100vw-1.5rem))] rounded-2xl border border-white/[.1] bg-panel p-4 shadow-soft backdrop-blur-2xl"
      >
        <div className="mb-3 flex items-start justify-between gap-3">
          <div>
            <h2 id="site-theme-title" className="text-sm font-semibold text-white">Тема сайта</h2>
            <p className="mt-1 text-xs text-slate-400">Выберите палитру для интерфейса</p>
          </div>
          <span className="rounded-full border border-accent/25 bg-accent/10 px-2 py-1 text-[10px] font-semibold text-accent">{activeName}</span>
        </div>

        <div role="group" aria-label="Доступные темы" className="grid gap-2">
          {SITE_THEMES.map((theme) => {
            const selected = activeTheme === theme.id;
            return (
              <button
                key={theme.id}
                type="button"
                aria-pressed={selected}
                onClick={() => chooseTheme(theme.id)}
                className={`flex w-full items-center gap-3 rounded-xl border p-2.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${selected ? "border-accent/45 bg-white/[.055]" : "border-white/[.07] hover:border-white/[.16] hover:bg-white/[.035]"}`}
              >
                <span aria-hidden="true" className="flex h-10 w-[4.25rem] shrink-0 overflow-hidden rounded-lg border border-white/10">
                  {theme.swatches.map((swatch, index) => (
                    <span key={`${theme.id}-${swatch}`} className="flex-1" style={{ backgroundColor: swatch }}>
                      {index === 2 && <span className="mt-2 ml-1 block size-2 rounded-full bg-white/80" />}
                    </span>
                  ))}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-white">{theme.name}</span>
                  <span className="mt-0.5 block text-[11px] leading-4 text-slate-400">{theme.description}</span>
                </span>
                {selected && <Check aria-hidden="true" className="size-4 shrink-0 text-accent" />}
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
