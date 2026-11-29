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

const OriginalTaskSchema = z.object({
  source: z.literal("original"),
  external_id: z.string().trim().min(1).max(200),
  task_number: z.number().int().min(1).max(27),
  topic: z.string().trim().min(1).nullable(),
  difficulty: z.enum(["easy", "medium", "hard"]),
  condition: z.string().trim().min(1).max(4_000),
  answer: z.string().trim().min(1).max(5_000),
  created_at: z.string().datetime().optional(),
}).passthrough();

export type MockTaskCatalogEntry = z.infer<typeof ScraperTaskSchema>;
export type OriginalTaskCatalogEntry = z.infer<typeof OriginalTaskSchema>;

async function readJsonArray(filePath: string, description: string): Promise<unknown[]> {
  const contents = await readFile(filePath, "utf8");
  let input: unknown;
  try {
    input = JSON.parse(contents);
  } catch (error) {
    throw new Error(`${description} содержит некорректный JSON.`, { cause: error });
  }
  if (!Array.isArray(input)) throw new Error(`${description} должен содержать JSON-массив.`);
  return input;
}

export async function readMockTaskCatalog(): Promise<MockTaskCatalogEntry[]> {
  const tasksPath = path.resolve(process.cwd(), "scripts", "scraper", "data", "tasks.json");
  const input = await readJsonArray(tasksPath, "Файл scripts/scraper/data/tasks.json");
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

export async function readOriginalTaskCatalog(): Promise<OriginalTaskCatalogEntry[]> {
  const tasksPath = path.resolve(process.cwd(), "scripts", "scraper", "data", "authored_tasks.json");
  const input = await readJsonArray(tasksPath, "Файл scripts/scraper/data/authored_tasks.json");
  const parsed = z.array(OriginalTaskSchema).min(1).safeParse(input);
  if (!parsed.success) {
    throw new Error("Файл authored_tasks.json не соответствует схеме авторского каталога.", { cause: parsed.error });
  }

  const seenIds = new Set<string>();
  for (const task of parsed.data) {
    if (seenIds.has(task.external_id)) {
      throw new Error(`В authored_tasks.json повторяется идентификатор ${task.external_id}.`);
    }
    seenIds.add(task.external_id);
  }

  return parsed.data;
}
