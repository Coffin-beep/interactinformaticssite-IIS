import assert from "node:assert/strict";
import { test } from "node:test";
import { listTasks } from "@/lib/tasks/service";

test("official EGE number and internal catalog number remain separate filters", async () => {
  const previousDatabaseUrl = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;

  try {
    const official = await listTasks({ taskNumber: 1 });
    const internal = await listTasks({ catalogNumber: 2 });
    const both = await listTasks({ taskNumber: 1, catalogNumber: 2 });

    assert.equal(official.total, 1);
    assert.equal(official.tasks[0]?.taskNumber, 1);
    assert.deepEqual(official.catalogNumbers, Array.from({ length: 27 }, (_, index) => index + 1));
    assert.equal(internal.total, 1);
    assert.equal(internal.tasks[0]?.catalogNumber, 2);
    assert.equal(both.total, 0);
  } finally {
    if (previousDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousDatabaseUrl;
  }
});
