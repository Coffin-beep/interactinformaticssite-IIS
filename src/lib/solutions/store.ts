import { randomUUID } from "node:crypto";
import { readFile, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { readOriginalTaskCatalog } from "@/lib/solutions/catalog";
import { SolutionsFileSchema, type SolutionsFile } from "@/lib/solutions/schema";

const solutionsPath = path.resolve(process.cwd(), "data", "solutions.json");

export class SolutionsStoreError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "SolutionsStoreError";
  }
}

async function assertCatalogCoverage(solutions: SolutionsFile): Promise<void> {
  let taskIds: string[];
  try {
    taskIds = (await readOriginalTaskCatalog()).map(({ external_id }) => external_id);
  } catch (error) {
    throw new SolutionsStoreError("Не удалось проверить разборы по локальному каталогу заданий.", { cause: error });
  }

  const expected = [...taskIds].sort();
  const received = Object.keys(solutions).sort();
  if (expected.length !== received.length || expected.some((taskId, index) => taskId !== received[index])) {
    throw new SolutionsStoreError("Файл data/solutions.json должен содержать ровно по одному разбору для каждого авторского задания.");
  }
}

export async function readSolutionsFile(): Promise<SolutionsFile> {
  let contents: string;
  try {
    contents = await readFile(solutionsPath, "utf8");
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      throw new SolutionsStoreError("Файл data/solutions.json не найден.", { cause: error });
    }
    throw new SolutionsStoreError("Не удалось прочитать файл разборов.", { cause: error });
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(contents);
  } catch (error) {
    throw new SolutionsStoreError("Файл data/solutions.json содержит некорректный JSON.", { cause: error });
  }

  const parsed = SolutionsFileSchema.safeParse(parsedJson);
  if (!parsed.success) {
    throw new SolutionsStoreError("Файл data/solutions.json повреждён или не соответствует схеме.", { cause: parsed.error });
  }

  await assertCatalogCoverage(parsed.data);
  return parsed.data;
}

export async function writeSolutionsFile(input: unknown): Promise<SolutionsFile> {
  const parsed = SolutionsFileSchema.safeParse(input);
  if (!parsed.success) {
    throw new SolutionsStoreError("Данные разбора не соответствуют схеме.", { cause: parsed.error });
  }
  await assertCatalogCoverage(parsed.data);

  const temporaryPath = path.join(path.dirname(solutionsPath), `.solutions-${randomUUID()}.tmp`);
  try {
    await writeFile(temporaryPath, `${JSON.stringify(parsed.data, null, 2)}\n`, { encoding: "utf8", flag: "wx" });
    await rename(temporaryPath, solutionsPath);
  } catch (error) {
    await unlink(temporaryPath).catch(() => undefined);
    throw new SolutionsStoreError("Не удалось сохранить файл разборов.", { cause: error });
  }

  return parsed.data;
}
