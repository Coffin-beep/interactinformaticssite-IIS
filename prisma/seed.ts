import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import {
  AnswerFormat,
  Difficulty,
  Prisma,
  PrismaClient,
  RightsStatus,
  SolutionOrigin,
  SolutionStatus,
  TaskPublicationStatus,
} from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { readMockTaskCatalog } from "../src/lib/solutions/catalog";
import { SolutionsFileSchema, type SolutionsFile } from "../src/lib/solutions/schema";

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

interface SeedTask {
  source: string;
  external_id: string;
  task_number: number;
  topic: string | null;
  difficulty: "easy" | "medium" | "hard";
  condition: string;
  answer: string | null;
  solution_draft: string | null;
  raw_html?: string | null;
  parsed_at?: string;
}

const SOURCE_META: Record<string, { displayName: string; baseUrl: string }> = {
  mock: {
    displayName: "Демонстрационные задания",
    baseUrl: "https://example.invalid/mock",
  },
  kpolyakov: {
    displayName: "Сайт К. Ю. Полякова",
    baseUrl: "https://kpolyakov.spb.ru/school/ege.htm",
  },
  yandex_ege: {
    displayName: "Яндекс ЕГЭ",
    baseUrl: "https://education.yandex.ru/ege/",
  },
};

function toDifficulty(value: SeedTask["difficulty"]): Difficulty {
  if (value === "easy") return Difficulty.BASIC;
  if (value === "hard") return Difficulty.ADVANCED;
  return Difficulty.STANDARD;
}

function toAnswerFormat(answer: string | null, condition: string): AnswerFormat {
  if (/напишите\s+(?:программу|код)|составьте\s+программу/i.test(condition)) {
    return AnswerFormat.CODE;
  }
  if (answer && /^-?\d+$/.test(answer.trim())) return AnswerFormat.INTEGER;
  if (answer && /^-?\d+[.,]\d+$/.test(answer.trim())) return AnswerFormat.DECIMAL;
  return AnswerFormat.TEXT;
}

function slugify(value: string): string {
  const transliteration: Record<string, string> = {
    а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "yo", ж: "zh",
    з: "z", и: "i", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o",
    п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "kh", ц: "ts",
    ч: "ch", ш: "sh", щ: "shch", ы: "y", э: "e", ю: "yu", я: "ya",
  };
  const latin = [...value.toLocaleLowerCase("ru-RU")]
    .map((char) => transliteration[char] ?? char)
    .join("");
  return latin
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "topic";
}

function sourceUrl(record: SeedTask, baseUrl: string): string {
  if (/^https?:\/\//i.test(record.external_id)) return record.external_id;
  return `${baseUrl.replace(/\/$/, "")}#${encodeURIComponent(record.external_id)}`;
}

function parsedDate(value?: string): Date {
  if (!value) return new Date();
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? new Date() : date;
}

function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value).sort(([left], [right]) => left.localeCompare(right));
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${stableJson(item)}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

async function readTasks(): Promise<SeedTask[]> {
  const filePath = path.resolve(process.cwd(), "scripts/scraper/data/tasks.json");
  const raw = await readFile(filePath, "utf8");
  const records: unknown = JSON.parse(raw);
  if (!Array.isArray(records)) throw new Error("tasks.json must contain a JSON array");

  return records.map((record, index) => {
    if (!record || typeof record !== "object") {
      throw new Error(`tasks.json record ${index} is not an object`);
    }
    const candidate = record as Partial<SeedTask>;
    if (
      typeof candidate.source !== "string" ||
      typeof candidate.external_id !== "string" ||
      typeof candidate.task_number !== "number" ||
      typeof candidate.condition !== "string" ||
      candidate.task_number < 1 ||
      candidate.task_number > 27
    ) {
      throw new Error(`tasks.json record ${index} is missing required fields or has an invalid task_number`);
    }
    return {
      source: candidate.source,
      external_id: candidate.external_id,
      task_number: candidate.task_number,
      topic: typeof candidate.topic === "string" ? candidate.topic : null,
      difficulty: candidate.difficulty === "easy" || candidate.difficulty === "hard" ? candidate.difficulty : "medium",
      condition: candidate.condition,
      answer: typeof candidate.answer === "string" ? candidate.answer : null,
      solution_draft: typeof candidate.solution_draft === "string" ? candidate.solution_draft : null,
      raw_html: typeof candidate.raw_html === "string" ? candidate.raw_html : null,
      parsed_at: typeof candidate.parsed_at === "string" ? candidate.parsed_at : undefined,
    };
  });
}

async function readDetailedSolutions(): Promise<SolutionsFile> {
  const filePath = path.resolve(process.cwd(), "data", "mock_solutions.json");
  let input: unknown;
  try {
    input = JSON.parse(await readFile(filePath, "utf8"));
  } catch (error) {
    throw new Error(`Could not read valid JSON from ${filePath}`, { cause: error });
  }

  const parsed = SolutionsFileSchema.safeParse(input);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join(".") || "solutions"}: ${issue.message}`)
      .join("; ");
    throw new Error(`mock_solutions.json validation failed: ${issues}`);
  }

  const mockTasks = await readMockTaskCatalog();
  const mockTaskNumbers = mockTasks.map(({ task_number }) => task_number).sort((left, right) => left - right);
  const solutionTaskNumbers = Object.keys(parsed.data)
    .map((key) => Number(key.slice("task_".length)))
    .sort((left, right) => left - right);
  if (
    mockTaskNumbers.length !== 27 ||
    mockTaskNumbers.some((number, index) => number !== index + 1) ||
    solutionTaskNumbers.length !== mockTaskNumbers.length ||
    solutionTaskNumbers.some((number, index) => number !== mockTaskNumbers[index])
  ) {
    throw new Error("solutions.json must contain one structured solution for each of the 27 mock tasks (task numbers 1–27).");
  }

  return parsed.data;
}

async function main(): Promise<void> {
  const [records, solutions] = await Promise.all([readTasks(), readDetailedSolutions()]);
  let createdCount = 0;
  let updatedCount = 0;

  for (const record of records) {
    const result = await prisma.$transaction(async (tx) => {
      const sourceKey = record.source.trim().toLocaleLowerCase("ru-RU") || "unknown";
      const meta = SOURCE_META[sourceKey];
      if (!meta) throw new Error(`Unknown source key "${sourceKey}"; review it and add source metadata before importing.`);
      const isMock = sourceKey === "mock";
      const source = await tx.source.upsert({
        where: { key: sourceKey },
        update: { displayName: meta.displayName, baseUrl: meta.baseUrl },
        create: {
          key: sourceKey,
          displayName: meta.displayName,
          baseUrl: meta.baseUrl,
          crawlApproved: false,
        },
      });

      const taskType = await tx.taskType.upsert({
        where: { number: record.task_number },
        update: {},
        create: {
          number: record.task_number,
          slug: `task-${record.task_number}`,
          title: `Задание №${record.task_number}`,
          description: `Задание типа ${record.task_number} ЕГЭ по информатике`,
        },
      });

      const canonicalUrl = sourceUrl(record, meta.baseUrl);
      const contentHash = createHash("sha256")
        .update(stableJson({ condition: record.condition, answer: record.answer, topic: record.topic, difficulty: record.difficulty }))
        .digest("hex");
      const sourceRecord = await tx.taskSource.findUnique({
        where: { sourceId_canonicalUrl: { sourceId: source.id, canonicalUrl } },
        select: {
          taskId: true,
          contentHash: true,
          task: { select: { status: true } },
        },
      });
      const contentChanged = !sourceRecord || sourceRecord.contentHash !== contentHash;
      const taskStatus = isMock
        ? TaskPublicationStatus.PUBLISHED
        : sourceRecord && !contentChanged
          ? sourceRecord.task.status
          : TaskPublicationStatus.DRAFT;
      const taskData = {
        taskTypeId: taskType.id,
        statement: record.condition,
        expectedAnswer: record.answer,
        answerFormat: toAnswerFormat(record.answer, record.condition),
        difficulty: toDifficulty(record.difficulty),
        status: taskStatus,
      };
      const task = sourceRecord
        ? await tx.task.update({ where: { id: sourceRecord.taskId }, data: taskData })
        : await tx.task.create({ data: taskData });

      const topicNames = record.topic?.trim() ? [record.topic.trim()] : [];
      await tx.taskTopic.deleteMany({ where: { taskId: task.id } });
      for (const name of topicNames) {
        const topicSlug = `${slugify(name)}-${createHash("sha256").update(name).digest("hex").slice(0, 8)}`;
        const topic = await tx.topic.upsert({
          where: { name },
          update: {},
          create: { name, slug: topicSlug },
        });
        await tx.taskTopic.create({ data: { taskId: task.id, topicId: topic.id } });
      }

      const timestamp = parsedDate(record.parsed_at);
      await tx.taskSource.upsert({
        where: { sourceId_canonicalUrl: { sourceId: source.id, canonicalUrl } },
        update: {
          taskId: task.id,
          externalId: record.external_id,
          officialAnswer: record.answer,
          rightsStatus: isMock ? RightsStatus.PERMISSION_GRANTED : RightsStatus.UNKNOWN,
          contentHash,
          adapterMetadata: {
            sourceKey,
            topic: record.topic,
            difficulty: record.difficulty,
            rawHtmlIncluded: Boolean(record.raw_html),
          } satisfies Prisma.InputJsonObject,
          fetchedAt: timestamp,
        },
        create: {
          taskId: task.id,
          sourceId: source.id,
          canonicalUrl,
          externalId: record.external_id,
          officialAnswer: record.answer,
          rightsStatus: isMock ? RightsStatus.PERMISSION_GRANTED : RightsStatus.UNKNOWN,
          contentHash,
          adapterMetadata: {
            sourceKey,
            topic: record.topic,
            difficulty: record.difficulty,
            rawHtmlIncluded: Boolean(record.raw_html),
          } satisfies Prisma.InputJsonObject,
          fetchedAt: timestamp,
        },
      });

      const detailedSolution = isMock ? solutions[`task_${record.task_number}`] : undefined;
      if (isMock && !detailedSolution) {
        throw new Error(`No detailed solution found for mock task ${record.task_number}.`);
      }

      const steps: Prisma.InputJsonValue | null = detailedSolution
        ? {
            taskId: detailedSolution.taskId,
            analysis: detailedSolution.analysis,
            key_idea: detailedSolution.key_idea,
            step_by_step: detailedSolution.step_by_step,
            code_example: detailedSolution.code_example,
            answer_explanation: detailedSolution.answer_explanation,
          } satisfies Prisma.InputJsonObject
        : record.solution_draft?.trim()
          ? [
              {
                step: 1,
                title: "Разбор",
                explanation: record.solution_draft.trim(),
              },
            ] satisfies Prisma.InputJsonValue
          : null;

      if (steps) {
        const solutionKey = { taskId: task.id, version: 1 };
        const existingSolution = await tx.solution.findUnique({
          where: { taskId_version: solutionKey },
          select: { status: true, steps: true, publishedAt: true, origin: true },
        });
        const preserveEditorial = !isMock && existingSolution?.origin === SolutionOrigin.EDITORIAL;
        if (!preserveEditorial) {
          const solutionStatus = isMock
            ? SolutionStatus.PUBLISHED
            : existingSolution && !contentChanged && stableJson(existingSolution.steps) === stableJson(steps)
              ? existingSolution.status
              : SolutionStatus.DRAFT;
          const publishedAt = solutionStatus === SolutionStatus.PUBLISHED
            ? existingSolution?.publishedAt ?? new Date()
            : null;
          await tx.solution.upsert({
            where: { taskId_version: solutionKey },
            update: {
              origin: isMock ? SolutionOrigin.EDITORIAL : SolutionOrigin.IMPORTED,
              status: solutionStatus,
              steps,
              publishedAt,
            },
            create: {
              ...solutionKey,
              origin: isMock ? SolutionOrigin.EDITORIAL : SolutionOrigin.IMPORTED,
              status: solutionStatus,
              steps,
              publishedAt,
            },
          });
        }
      }

      return sourceRecord ? "updated" as const : "created" as const;
    });
    if (result === "updated") updatedCount += 1;
    else createdCount += 1;
  }
  console.info(`Seed completed: ${createdCount} created, ${updatedCount} updated from ${records.length} record(s).`);
}

main()
  .catch((error: unknown) => {
    console.error("Prisma seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
