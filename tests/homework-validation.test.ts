import assert from "node:assert/strict";
import { test } from "node:test";
import { assignHomeworkSchema, createHomeworkSchema } from "@/lib/homework/validation";

function validHomework(overrides: Record<string, unknown> = {}) {
  return {
    title: "  Графы и таблицы  ",
    description: "",
    deadline: new Date(Date.now() + 86_400_000).toISOString(),
    taskIds: ["task-a"],
    studentIds: [],
    ...overrides,
  };
}

test("accepts a titled homework with a future deadline and at least one task", () => {
  const parsed = createHomeworkSchema.safeParse(validHomework());
  assert.equal(parsed.success, true);
  if (parsed.success) {
    assert.equal(parsed.data.title, "Графы и таблицы");
    assert.deepEqual(parsed.data.studentIds, []);
  }
});

test("rejects an empty title and an empty task list", () => {
  assert.equal(createHomeworkSchema.safeParse(validHomework({ title: "   " })).success, false);
  assert.equal(createHomeworkSchema.safeParse(validHomework({ taskIds: [] })).success, false);
});

test("rejects expired or invalid deadlines", () => {
  assert.equal(createHomeworkSchema.safeParse(validHomework({ deadline: new Date(Date.now() - 1_000).toISOString() })).success, false);
  assert.equal(createHomeworkSchema.safeParse(validHomework({ deadline: "not-a-date" })).success, false);
});

test("rejects duplicate task/student IDs and untrusted role fields", () => {
  assert.equal(createHomeworkSchema.safeParse(validHomework({ taskIds: ["task-a", "task-a"] })).success, false);
  assert.equal(createHomeworkSchema.safeParse(validHomework({ studentIds: ["student-a", "student-a"] })).success, false);
  assert.equal(createHomeworkSchema.safeParse(validHomework({ role: "ADMIN" })).success, false);
});

test("assignment requires a non-empty list of distinct student IDs", () => {
  assert.equal(assignHomeworkSchema.safeParse({ studentIds: ["student-a"] }).success, true);
  assert.equal(assignHomeworkSchema.safeParse({ studentIds: [] }).success, false);
  assert.equal(assignHomeworkSchema.safeParse({ studentIds: ["student-a", "student-a"] }).success, false);
});
