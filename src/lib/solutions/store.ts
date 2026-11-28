import { randomUUID } from "node:crypto";
import { readFile, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { SolutionsFileSchema, type SolutionsFile } from "@/lib/solutions/schema";

const solutionsPath = path.resolve(process.cwd(), "data", "solutions.json");

export class SolutionsStoreError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "SolutionsStoreError";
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

  return parsed.data;
}

export async function writeSolutionsFile(input: unknown): Promise<SolutionsFile> {
  const parsed = SolutionsFileSchema.safeParse(input);
  if (!parsed.success) {
    throw new SolutionsStoreError("Данные разбора не соответствуют схеме.", { cause: parsed.error });
  }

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
