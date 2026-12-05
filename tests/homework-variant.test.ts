import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_HOMEWORK_DEADLINE_DAYS, defaultHomeworkDeadline } from "@/lib/homework/defaults";
import { EGE_TASK_COUNT, MissingEgeTaskNumbersError, selectFullEgeVariant } from "@/lib/homework/variant";

test("default homework deadline is one week after creation time", () => {
  const createdAt = new Date("2026-12-02T12:34:56.000Z");
  const deadline = defaultHomeworkDeadline(createdAt);

  assert.equal(DEFAULT_HOMEWORK_DEADLINE_DAYS, 7);
  assert.equal(deadline.toISOString(), "2026-12-09T12:34:56.000Z");
});

test("full EGE variant contains exactly one task for each official number 1 through 27", () => {
  const candidates = Array.from({ length: EGE_TASK_COUNT }, (_, index) => ({
    id: `task-${index + 1}`,
    taskNumber: index + 1,
  }));
  const ids = selectFullEgeVariant(candidates);

  assert.equal(ids.length, 27);
  assert.deepEqual(ids, candidates.map(({ id }) => id));
  assert.equal(new Set(ids).size, 27);
});

test("chooses one published candidate per official number when variants are available", () => {
  const candidates = [
    ...Array.from({ length: EGE_TASK_COUNT }, (_, index) => ({
      id: `task-${index + 1}-a`,
      taskNumber: index + 1,
    })),
    { id: "task-1-b", taskNumber: 1 },
    { id: "task-15-b", taskNumber: 15 },
  ];
  const selected = selectFullEgeVariant(candidates, (length) => length - 1);

  assert.equal(selected.length, 27);
  assert.equal(selected[0], "task-1-b");
  assert.equal(selected[14], "task-15-b");
  assert.equal(new Set(selected).size, 27);
});

test("rejects a full exam when one or more official task numbers are unavailable", () => {
  const candidates = Array.from({ length: EGE_TASK_COUNT }, (_, index) => ({
    id: `task-${index + 1}`,
    taskNumber: index + 1,
  })).filter(({ taskNumber }) => taskNumber !== 6 && taskNumber !== 22);

  assert.throws(
    () => selectFullEgeVariant(candidates),
    (error: unknown) => error instanceof MissingEgeTaskNumbersError && error.missingNumbers.join(",") === "6,22",
  );
});
