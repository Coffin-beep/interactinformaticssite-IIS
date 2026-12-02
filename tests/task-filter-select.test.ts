import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { test } from "node:test";
import { Hash } from "lucide-react";
import { FilterSelect } from "@/components/tasks/filter-select";
import { TaskCatalog } from "@/components/tasks/task-catalog";
import type { TaskPageResult } from "@/lib/tasks/types";

test("filter dropdown renders an accessible, themed trigger with its selected value", () => {
  const html = renderToStaticMarkup(createElement(FilterSelect, {
    label: "Тема",
    options: [
      { value: "graphs", label: "Графы" },
      { value: "logic", label: "Логические выражения" },
    ],
    value: "graphs",
    onChange: () => undefined,
    emptyLabel: "Все темы",
    countLabel: "2 темы",
    icon: Hash,
  }));

  assert.match(html, /aria-haspopup="listbox"/);
  assert.match(html, /aria-expanded="false"/);
  assert.match(html, /Графы/);
  assert.doesNotMatch(html, /<select/);
});

test("catalog filter panel creates a stacking layer above result cards", () => {
  const initialData: TaskPageResult = {
    tasks: [],
    total: 0,
    page: 1,
    limit: 12,
    topics: ["Графы"],
    catalogNumbers: [1],
    source: "fixture",
  };
  const html = renderToStaticMarkup(createElement(TaskCatalog, { initialData }));

  assert.match(html, /class="relative z-20 mb-7 rounded/);
  assert.equal((html.match(/aria-haspopup="listbox"/g) ?? []).length, 4);
});
