import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { parseTaskStatement, TaskStatement } from "@/components/tasks/task-statement";

const condition = [
  "Найдите длину пути по таблице.",
  "",
  "|   | A | B |",
  "|---|---:|:---:|",
  "| A | — | 2 |",
  "| B | 2 | — |",
].join("\n");

test("parses Markdown tables into aligned cells and keeps surrounding prose", () => {
  const blocks = parseTaskStatement(condition);
  assert.equal(blocks.length, 2);
  assert.deepEqual(blocks[0], { type: "paragraph", text: "Найдите длину пути по таблице." });
  assert.deepEqual(blocks[1], {
    type: "table",
    table: {
      headers: ["", "A", "B"],
      rows: [
        ["A", "—", "2"],
        ["B", "2", "—"],
      ],
      alignments: ["center", "right", "center"],
    },
  });
});

test("renders task tables as responsive semantic HTML instead of raw pipe text", () => {
  const markup = renderToStaticMarkup(createElement(TaskStatement, { condition }));
  assert.match(markup, /role="region"/);
  assert.match(markup, /overflow-x-auto/);
  assert.match(markup, /<table/);
  assert.match(markup, /<th scope="col"/);
  assert.match(markup, /<td/);
  assert.doesNotMatch(markup, /\|---/);
});

test("summarizes tables in compact previews so task cards do not overflow", () => {
  const markup = renderToStaticMarkup(createElement(TaskStatement, { condition, preview: true }));
  assert.match(markup, /Таблица · 2 строк × 3 столбцов/);
  assert.doesNotMatch(markup, /<table/);
  assert.doesNotMatch(markup, /\|---/);
});
