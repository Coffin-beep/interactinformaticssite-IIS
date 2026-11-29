import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { TaskStatement } from "@/components/tasks/task-statement";

const condition = [
  "Найдите длину пути по таблице **длин дорог**.",
  "",
  "| Пункт | A | B |",
  "|:---|---:|:---:|",
  "| A | — | 2 |",
  "| B | 2 | — |",
].join("\n");

test("renders GFM tables as responsive, accessible semantic HTML", () => {
  const markup = renderToStaticMarkup(createElement(TaskStatement, { condition }));

  assert.match(markup, /<strong>длин дорог<\/strong>/);
  assert.match(markup, /role="region"/);
  assert.match(markup, /aria-label="Таблица из условия задания"/);
  assert.match(markup, /tabindex="0"/);
  assert.match(markup, /task-table-scroll/);
  assert.match(markup, /<table class="task-markdown-table">/);
  assert.match(markup, /<th scope="col"/);
  assert.match(markup, /style="text-align:right"/);
  assert.match(markup, /<td/);
  assert.doesNotMatch(markup, /\|---/);
});

test("shows a compact table placeholder in previews without overflowing cards", () => {
  const markup = renderToStaticMarkup(createElement(TaskStatement, { condition, preview: true }));

  assert.match(markup, /Таблица в условии/);
  assert.match(markup, /Найдите длину пути/);
  assert.doesNotMatch(markup, /<table/);
  assert.doesNotMatch(markup, /\|---/);
});
