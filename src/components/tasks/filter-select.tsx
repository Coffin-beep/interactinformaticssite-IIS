"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Check, ChevronDown, Search, type LucideIcon } from "lucide-react";

export interface FilterSelectOption {
  value: string;
  label: string;
}

interface FilterSelectProps {
  label: string;
  options: FilterSelectOption[];
  value: string;
  onChange: (value: string) => void;
  emptyLabel: string;
  countLabel?: string;
  icon: LucideIcon;
  searchPlaceholder?: string;
}

function normalizeSearch(value: string): string {
  return value.trim().toLocaleLowerCase("ru-RU").replace(/ё/g, "е");
}

export function FilterSelect({
  label,
  options,
  value,
  onChange,
  emptyLabel,
  countLabel,
  icon: Icon,
  searchPlaceholder = "Поиск по списку…",
}: FilterSelectProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const baseId = useId().replace(/:/g, "");
  const labelId = `${baseId}-label`;
  const valueId = `${baseId}-value`;
  const listId = `${baseId}-listbox`;

  const allOptions = useMemo(() => {
    const uniqueOptions = new Map<string, FilterSelectOption>();
    for (const option of options) {
      if (option.value) uniqueOptions.set(option.value, option);
    }
    return [{ value: "", label: emptyLabel }, ...uniqueOptions.values()];
  }, [emptyLabel, options]);
  const filteredOptions = useMemo(() => {
    const query = normalizeSearch(search);
    if (!query) return allOptions;
    return allOptions.filter((option) => normalizeSearch(option.label).includes(query));
  }, [allOptions, search]);
  const selectedLabel = allOptions.find((option) => option.value === value)?.label ?? emptyLabel;
  const activeDescendant = filteredOptions[activeIndex] ? `${listId}-option-${activeIndex}` : undefined;
  const visibleValueCount = filteredOptions.filter((option) => option.value).length;

  useEffect(() => {
    if (!open) return;
    searchRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const selectedIndex = filteredOptions.findIndex((option) => option.value === value);
    setActiveIndex(selectedIndex >= 0 ? selectedIndex : filteredOptions.length > 0 ? 0 : -1);
  }, [filteredOptions, open, value]);

  useEffect(() => {
    if (!open || activeIndex < 0) return;
    document.getElementById(`${listId}-option-${activeIndex}`)?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, listId, open]);

  useEffect(() => {
    if (!open) return;
    function closeOnOutsidePointer(event: PointerEvent) {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) {
        setOpen(false);
      }
    }
    document.addEventListener("pointerdown", closeOnOutsidePointer);
    return () => document.removeEventListener("pointerdown", closeOnOutsidePointer);
  }, [open]);

  function close(restoreFocus = false) {
    setOpen(false);
    setSearch("");
    if (restoreFocus) requestAnimationFrame(() => triggerRef.current?.focus());
  }

  function choose(option: FilterSelectOption) {
    onChange(option.value);
    close(true);
  }

  function handleSearchKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      close(true);
      return;
    }
    if (event.key === "Enter") {
      const activeOption = filteredOptions[activeIndex];
      if (activeOption) {
        event.preventDefault();
        choose(activeOption);
      }
      return;
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    if (!filteredOptions.length) return;
    setActiveIndex((current) => {
      if (event.key === "ArrowDown") return current < 0 || current >= filteredOptions.length - 1 ? 0 : current + 1;
      return current <= 0 ? filteredOptions.length - 1 : current - 1;
    });
  }

  return (
    <div className="block">
      <span id={labelId} className="mb-2 block text-xs font-semibold text-slate-400">{label}</span>
      <div
        ref={rootRef}
        className="relative"
        onBlurCapture={(event) => {
          const nextTarget = event.relatedTarget;
          if (!(nextTarget instanceof Node) || !event.currentTarget.contains(nextTarget)) setOpen(false);
        }}
      >
        <button
          ref={triggerRef}
          type="button"
          aria-labelledby={`${labelId} ${valueId}`}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={listId}
          onClick={() => {
            if (open) close();
            else {
              setSearch("");
              setOpen(true);
            }
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              setSearch("");
              setOpen(true);
            }
          }}
          className={`group flex min-h-11 w-full items-center justify-between gap-3 rounded-xl border px-3 text-left text-sm transition duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-ink ${open ? "border-violet-200/35 bg-white/[.06] shadow-[0_0_0_1px_rgba(167,139,250,.08),0_10px_30px_rgba(0,0,0,.12)]" : "border-white/[.1] bg-ink/80 hover:border-white/[.18] hover:bg-white/[.035]"}`}
        >
          <span className="flex min-w-0 items-center gap-2.5">
            <span className={`grid size-8 shrink-0 place-items-center rounded-lg border transition-colors ${value ? "border-violet-200/15 bg-violet-200/[.08] text-violet-100" : "border-cyan-200/10 bg-cyan-200/[.06] text-cyan-100"}`}>
              <Icon aria-hidden="true" className="size-4" />
            </span>
            <span id={valueId} className={`min-w-0 truncate ${value ? "font-medium text-white" : "text-slate-300"}`}>{selectedLabel}</span>
          </span>
          <ChevronDown aria-hidden="true" className={`size-4 shrink-0 text-slate-400 transition-transform duration-200 group-hover:text-slate-200 ${open ? "rotate-180 text-violet-200" : ""}`} />
        </button>

        {open && (
          <div className="filter-select-popover absolute left-0 top-full z-40 mt-2 w-full rounded-2xl border border-white/[.12] bg-panel/95 p-2 shadow-[0_24px_70px_rgba(0,0,0,.58)] ring-1 ring-black/20 backdrop-blur-2xl">
            <div className="flex items-center justify-between gap-3 px-2 pb-2 pt-1">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[.14em] text-slate-300">{label}</p>
                <p className="mt-0.5 text-[10px] text-slate-500">Выберите значение из списка</p>
              </div>
              <span className="shrink-0 rounded-full border border-white/[.08] bg-white/[.035] px-2 py-1 text-[10px] font-medium text-slate-400">
                {countLabel ?? `${options.length} значений`}
              </span>
            </div>

            <label className="relative block">
              <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-500" />
              <input
                ref={searchRef}
                type="search"
                role="combobox"
                aria-label={`Поиск: ${label}`}
                aria-autocomplete="list"
                aria-haspopup="listbox"
                aria-expanded="true"
                aria-controls={listId}
                aria-activedescendant={activeDescendant}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                onKeyDown={handleSearchKeyDown}
                placeholder={searchPlaceholder}
                autoComplete="off"
                className="h-10 w-full rounded-xl border border-white/[.09] bg-black/20 pl-9 pr-3 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-violet-200/30 focus:bg-black/30 focus:ring-2 focus:ring-violet-300/10"
              />
            </label>

            <div
              id={listId}
              role="listbox"
              aria-label={label}
              className="filter-select-options mt-2 max-h-64 overflow-y-auto overscroll-contain rounded-xl p-1"
            >
              {filteredOptions.length > 0 ? filteredOptions.map((option, index) => {
                const selected = option.value === value;
                const active = index === activeIndex;
                return (
                  <button
                    key={option.value || "all-options"}
                    id={`${listId}-option-${index}`}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    tabIndex={-1}
                    onMouseDown={(event) => event.preventDefault()}
                    onMouseMove={() => setActiveIndex(index)}
                    onClick={() => choose(option)}
                    className={`flex min-h-10 w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors ${active ? "bg-violet-200/[.09] text-white" : "text-slate-300 hover:bg-white/[.045] hover:text-white"} ${selected ? "font-semibold" : "font-normal"}`}
                  >
                    <span className={`grid size-7 shrink-0 place-items-center rounded-md border ${selected ? "border-violet-200/20 bg-violet-200/[.1] text-violet-100" : option.value ? "border-white/[.06] bg-white/[.025] text-slate-500" : "border-cyan-200/10 bg-cyan-200/[.05] text-cyan-100/80"}`}>
                      {option.value ? <span aria-hidden="true" className={`size-1.5 rounded-full ${selected ? "bg-violet-200 shadow-[0_0_10px_rgba(196,181,253,.8)]" : "bg-slate-500"}`} /> : <Icon aria-hidden="true" className="size-3.5" />}
                    </span>
                    <span className="min-w-0 flex-1 break-words leading-5">{option.label}</span>
                    {selected && <Check aria-hidden="true" className="size-4 shrink-0 text-violet-200" />}
                  </button>
                );
              }) : (
                <div className="px-3 py-7 text-center" role="status">
                  <Search aria-hidden="true" className="mx-auto size-5 text-slate-500" />
                  <p className="mt-2 text-xs font-medium text-slate-300">Ничего не найдено</p>
                  <p className="mt-1 text-[11px] text-slate-500">Попробуйте изменить запрос</p>
                </div>
              )}
            </div>

            <div className="mt-1 flex items-center justify-between gap-2 border-t border-white/[.06] px-2 pt-2 text-[10px] text-slate-500">
              <span>{normalizeSearch(search) ? `Совпадений: ${visibleValueCount}` : "Все значения доступны"}</span>
              <span aria-hidden="true" className="flex items-center gap-1">
                <kbd className="rounded border border-white/[.08] bg-white/[.035] px-1 py-0.5">↑</kbd>
                <kbd className="rounded border border-white/[.08] bg-white/[.035] px-1 py-0.5">↓</kbd>
                <span>затем Enter</span>
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
