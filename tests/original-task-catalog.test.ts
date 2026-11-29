import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { fixtureTasks } from "@/lib/tasks/fixture";
import { readMockTaskCatalog, readOriginalTaskCatalog } from "@/lib/solutions/catalog";
import { SolutionsFileSchema } from "@/lib/solutions/schema";
import { readSolutionsFile } from "@/lib/solutions/store";

const expectedAnswers = [
  "13", "1", "7", "675", "9", "6", "60", "1/7", "56", "4", "105", "1", "8", "42",
  "4", "16", "8", "5", "2", "2", "40", "12", "4", "3", "24", "15", "19988",
];

test("the local practice fixture contains only the 27 authored tasks", async () => {
  const catalog = await readOriginalTaskCatalog();

  assert.equal(catalog.length, 27);
  assert.deepEqual(catalog.map((task) => task.task_number).sort((a, b) => a - b), Array.from({ length: 27 }, (_, index) => index + 1));
  assert.equal(new Set(catalog.map((task) => task.external_id)).size, catalog.length);
  assert.ok(catalog.every((task) => task.source === "original" && task.condition.length > 0));
  assert.deepEqual(catalog.map((task) => task.answer), expectedAnswers);

  assert.equal(fixtureTasks.length, catalog.length);
  assert.deepEqual(fixtureTasks.map((task) => task.id), catalog.map((task) => task.external_id));
  assert.ok(fixtureTasks.every((task) => task.isOriginal && !task.isDemo));
});

test("every authored task has one schema-valid, ID-matched solution", async () => {
  const catalog = await readOriginalTaskCatalog();
  const solutions = await readSolutionsFile();
  const taskIds = catalog.map((task) => task.external_id).sort();

  assert.deepEqual(Object.keys(solutions).sort(), taskIds);
  for (const task of catalog) {
    const solution = solutions[task.external_id];
    assert.ok(solution, `missing solution for ${task.external_id}`);
    assert.equal(solution.taskId, task.external_id);
    assert.ok(solution.step_by_step.length >= 3);
    assert.ok(solution.answer_explanation.trim().length > 0);
  }
});

test("Prisma seed uses the active authored catalog while offline mock data stays separate", async () => {
  const [legacyText, seedSource] = await Promise.all([
    readFile("data/mock_solutions.json", "utf8"),
    readFile("prisma/seed.ts", "utf8"),
  ]);
  const legacySolutions = JSON.parse(legacyText) as unknown;
  const mockTasks = await readMockTaskCatalog();

  assert.equal(SolutionsFileSchema.safeParse(legacySolutions).success, true);
  assert.equal(mockTasks.length, 27);
  assert.ok(mockTasks.every((task) => task.source === "mock"));
  assert.match(seedSource, /readOriginalTaskCatalog/);
  assert.match(seedSource, /data[\s\S]*solutions\.json/);
  assert.doesNotMatch(seedSource, /readMockTaskCatalog|mock_solutions\.json|scripts\/scraper\/data\/tasks\.json/);
});
