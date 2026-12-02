"use client";

import { useEffect, useMemo, useState } from "react";
import { BookOpenCheck, ChevronLeft, ChevronRight, Hash, Layers3, RotateCcw, Search, SlidersHorizontal, TriangleAlert } from "lucide-react";
import { TaskCard } from "@/components/tasks/task-card";
import { TaskCardSkeleton } from "@/components/tasks/task-card-skeleton";
import { FilterSelect } from "@/components/tasks/filter-select";
import { Button, buttonClassName } from "@/components/ui/button";
import type { Difficulty, TaskPageResult } from "@/lib/tasks/types";

const TASK_NUMBERS = Array.from({ length: 27 }, (_, index) => index + 1);
const DIFFICULTIES: Array<{ value: Difficulty; label: string }> = [
  { value: "easy", label: "Базовый уровень" },
  { value: "medium", label: "Средний уровень" },
  { value: "hard", label: "Продвинутый уровень" },
];

function formatCount(count: number, one: string, few: string, many: string): string {
  const lastTwoDigits = count % 100;
  const lastDigit = count % 10;
  const unit = lastTwoDigits >= 11 && lastTwoDigits <= 14
    ? many
    : lastDigit === 1
      ? one
      : lastDigit >= 2 && lastDigit <= 4
        ? few
        : many;
  return `${count} ${unit}`;
}

interface TaskCatalogProps {
  initialData: TaskPageResult;
}

function scrollToTop() {
  const behavior: ScrollBehavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
  window.scrollTo({ top: 0, behavior });
}

export function TaskCatalog({ initialData }: TaskCatalogProps) {
  const [data, setData] = useState(initialData);
  const [taskNumber, setTaskNumber] = useState("");
  const [catalogNumber, setCatalogNumber] = useState("");
  const [topic, setTopic] = useState("");
  const [difficulty, setDifficulty] = useState<Difficulty | "">("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const query = useMemo(() => {
    const params = new URLSearchParams({ page: String(page), limit: "12" });
    if (taskNumber) params.set("taskNumber", taskNumber);
    if (catalogNumber) params.set("catalogNumber", catalogNumber);
    if (topic) params.set("topic", topic);
    if (difficulty) params.set("difficulty", difficulty);
    return params.toString();
  }, [taskNumber, catalogNumber, topic, difficulty, page]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    fetch(`/api/tasks?${query}`, { signal: controller.signal, headers: { Accept: "application/json" } })
      .then(async (response) => {
        const body: unknown = await response.json();
        if (!response.ok) {
          const message = body && typeof body === "object" && "error" in body ? String(body.error) : "Не удалось загрузить задания.";
          throw new Error(message);
        }
        return body as TaskPageResult;
      })
      .then(setData)
      .catch((fetchError: unknown) => {
        if (fetchError instanceof Error && fetchError.name === "AbortError") return;
        setError(fetchError instanceof Error ? fetchError.message : "Не удалось загрузить задания.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [query, refreshKey]);

  const pageCount = Math.max(1, Math.ceil(data.total / data.limit));
  const firstNumber = data.total === 0 ? 0 : (data.page - 1) * data.limit + 1;
  const lastNumber = Math.min(data.page * data.limit, data.total);

  function resetFilters() {
    setTaskNumber("");
    setCatalogNumber("");
    setTopic("");
    setDifficulty("");
    setPage(1);
  }

  return (
    <section aria-labelledby="catalog-heading" className="page-shell pb-16 pt-10 sm:pb-24 sm:pt-14">
      <div className="mb-8 flex flex-col gap-5 border-b border-white/[.08] pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[.18em] text-cyan-200">
            <BookOpenCheck aria-hidden="true" className="size-4" /> Библиотека практики
          </p>
          <h1 id="catalog-heading" className="mt-3 text-3xl font-bold tracking-[-.035em] text-white sm:text-4xl">Каталог заданий</h1>
          <p className="mt-2 max-w-xl text-sm leading-6 text-slate-400">Ищите по официальному номеру ЕГЭ или внутреннему номеру варианта, теме и уровню сложности.</p>
        </div>
        <div className="flex items-center gap-4 rounded-2xl border border-white/[.08] bg-gradient-to-br from-white/[.055] to-white/[.02] px-4 py-3 shadow-soft">
          <span aria-hidden="true" className="grid size-10 place-items-center rounded-xl border border-cyan-200/10 bg-cyan-200/[.07] text-cyan-100">
            <BookOpenCheck className="size-4" />
          </span>
          <p className="text-sm text-slate-400" aria-live="polite">
            {loading ? "Обновляем каталог…" : data.total === 0 ? "Ничего не найдено" : <><span className="font-bold text-white">{firstNumber}–{lastNumber}</span> из <span className="font-semibold text-white">{data.total}</span> заданий</>}
          </p>
        </div>
      </div>

      {data.source === "fixture" && (
        <div className="mb-6 flex flex-col gap-2 rounded-2xl border border-cyan-200/15 bg-cyan-200/[.045] p-4 text-sm text-cyan-100/90 sm:flex-row sm:items-start">
          <BookOpenCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <p><strong className="font-semibold text-cyan-100">Авторский каталог.</strong> Задания составлены для этого проекта и предназначены для тренировки; это не официальный банк ЕГЭ.</p>
        </div>
      )}
      {data.source === "database" && data.tasks.some((task) => task.isDemo) && (
        <div className="mb-6 flex flex-col gap-2 rounded-2xl border border-amber-200/15 bg-amber-200/[.045] p-4 text-sm text-amber-100/90 sm:flex-row sm:items-start">
          <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <p><strong className="font-semibold text-amber-100">Демонстрационный набор.</strong> В текущей выдаче есть синтетические задания из scraper JSON; они помечены как «Демо» и не являются официальным банком ЕГЭ.</p>
        </div>
      )}

      <div className="relative z-20 mb-7 rounded-[1.7rem] border border-white/[.08] bg-gradient-to-br from-panel/95 via-panel/85 to-panel/65 p-4 shadow-soft backdrop-blur-xl sm:p-5">
        <div className="mb-4 flex items-center justify-between gap-4 border-b border-white/[.07] pb-4">
          <div className="flex items-center gap-3">
            <span className="grid size-9 place-items-center rounded-xl border border-violet-200/10 bg-violet-300/[.07] text-violet-100">
              <SlidersHorizontal aria-hidden="true" className="size-4" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-white">Настройте подбор</h2>
              <p className="mt-0.5 text-xs text-slate-400">Сузьте каталог по удобным параметрам</p>
            </div>
          </div>
          <span aria-hidden="true" className="hidden rounded-full border border-white/[.08] bg-white/[.03] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[.13em] text-slate-400 sm:inline-flex">4 фильтра</span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[0.85fr_0.85fr_1.3fr_1fr_auto]">
          <FilterSelect
            label="Официальный номер ЕГЭ"
            options={TASK_NUMBERS.map((number) => ({ value: String(number), label: `Задание ${number}` }))}
            value={taskNumber}
            onChange={(value) => { setTaskNumber(value); setPage(1); }}
            emptyLabel="Все номера"
            countLabel={formatCount(TASK_NUMBERS.length, "номер", "номера", "номеров")}
            icon={BookOpenCheck}
            searchPlaceholder="Найти задание…"
          />
          <FilterSelect
            label="Внутренний номер"
            options={data.catalogNumbers.map((number) => ({ value: String(number), label: `Вариант № ${number}` }))}
            value={catalogNumber}
            onChange={(value) => { setCatalogNumber(value); setPage(1); }}
            emptyLabel="Все варианты"
            countLabel={formatCount(data.catalogNumbers.length, "вариант", "варианта", "вариантов")}
            icon={Hash}
            searchPlaceholder="Найти номер варианта…"
          />
          <FilterSelect
            label="Тема"
            options={data.topics.map((item) => ({ value: item, label: item }))}
            value={topic}
            onChange={(value) => { setTopic(value); setPage(1); }}
            emptyLabel="Все темы"
            countLabel={formatCount(data.topics.length, "тема", "темы", "тем")}
            icon={Layers3}
            searchPlaceholder="Найти тему…"
          />
          <FilterSelect
            label="Сложность"
            options={DIFFICULTIES.map((item) => ({ value: item.value, label: item.label }))}
            value={difficulty}
            onChange={(value) => { setDifficulty(value as Difficulty | ""); setPage(1); }}
            emptyLabel="Любая сложность"
            countLabel={formatCount(DIFFICULTIES.length, "уровень", "уровня", "уровней")}
            icon={SlidersHorizontal}
            searchPlaceholder="Найти уровень…"
          />
          <div className="flex items-end">
            <button type="button" onClick={resetFilters} className={buttonClassName({ variant: "ghost", size: "md", className: "w-full sm:w-auto" })}>
              <RotateCcw aria-hidden="true" className="size-4" /> Сбросить
            </button>
          </div>
        </div>
      </div>

      {error ? (
        <div role="alert" className="rounded-3xl border border-rose-300/15 bg-rose-300/[.04] px-6 py-10 text-center">
          <TriangleAlert aria-hidden="true" className="mx-auto size-7 text-rose-200" />
          <h2 className="mt-4 text-lg font-semibold">Не удалось обновить список</h2>
          <p className="mt-2 text-sm text-slate-400">{error}</p>
          <Button className="mt-5" variant="secondary" onClick={() => setRefreshKey((value) => value + 1)}><RotateCcw aria-hidden="true" className="size-4" /> Повторить</Button>
        </div>
      ) : loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Загрузка заданий">
          {Array.from({ length: 6 }, (_, index) => <TaskCardSkeleton key={index} />)}
        </div>
      ) : data.tasks.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-white/[.13] bg-white/[.02] px-5 py-14 text-center">
          <Search aria-hidden="true" className="mx-auto size-8 text-slate-400" />
          <h2 className="mt-4 text-lg font-semibold text-white">По этим фильтрам ничего нет</h2>
          <p className="mt-2 text-sm text-slate-400">Измените условия поиска или сбросьте фильтры.</p>
          <Button variant="secondary" className="mt-5" onClick={resetFilters}>Сбросить фильтры</Button>
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data.tasks.map((task) => <TaskCard key={task.id} task={task} />)}
          </div>
          <nav aria-label="Страницы каталога" className="mt-8 flex flex-col items-center justify-between gap-4 border-t border-white/[.07] pt-6 sm:flex-row">
            <p className="text-xs text-slate-400">Показано по 12 заданий на странице</p>
            <div className="flex items-center gap-3">
              <button type="button" onClick={() => { setPage((value) => Math.max(1, value - 1)); scrollToTop(); }} disabled={page <= 1 || loading} className={buttonClassName({ variant: "secondary", size: "sm" })}>
                <ChevronLeft aria-hidden="true" className="size-4" /> Назад
              </button>
              <span className="min-w-20 text-center text-xs font-medium text-slate-400">Стр. {page} / {pageCount}</span>
              <button type="button" onClick={() => { setPage((value) => Math.min(pageCount, value + 1)); scrollToTop(); }} disabled={page >= pageCount || loading} className={buttonClassName({ variant: "secondary", size: "sm" })}>
                Далее <ChevronRight aria-hidden="true" className="size-4" />
              </button>
            </div>
          </nav>
        </>
      )}
    </section>
  );
}
