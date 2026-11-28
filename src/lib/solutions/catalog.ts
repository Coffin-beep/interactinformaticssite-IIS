import { readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";

const ScraperTaskSchema = z.object({
  source: z.string().min(1),
  external_id: z.string().trim().min(1),
  task_number: z.number().int().min(1).max(27),
  topic: z.string().nullable(),
  condition: z.string().trim().min(1),
}).passthrough();

export type MockTaskCatalogEntry = z.infer<typeof ScraperTaskSchema>;

export async function readMockTaskCatalog(): Promise<MockTaskCatalogEntry[]> {
  const tasksPath = path.resolve(process.cwd(), "scripts", "scraper", "data", "tasks.json");
  const contents = await readFile(tasksPath, "utf8");

  let input: unknown;
  try {
    input = JSON.parse(contents);
  } catch (error) {
    throw new Error("Файл scripts/scraper/data/tasks.json содержит некорректный JSON.", { cause: error });
  }

  const parsed = z.array(ScraperTaskSchema).safeParse(input);
  if (!parsed.success) {
    throw new Error("Файл tasks.json не соответствует схеме каталога.", { cause: parsed.error });
  }

  const mockTasks = parsed.data.filter((task) => task.source.trim().toLocaleLowerCase("ru-RU") === "mock");
  const seenNumbers = new Set<number>();
  for (const task of mockTasks) {
    if (seenNumbers.has(task.task_number)) {
      throw new Error(`В tasks.json повторяется номер mock-задания ${task.task_number}.`);
    }
    seenNumbers.add(task.task_number);
  }

  return mockTasks;
}
