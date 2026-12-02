import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnvFile } from "node:process";
import {
  AnswerFormat,
  Difficulty,
  Prisma,
  RightsStatus,
  TaskPublicationStatus,
  type PrismaClient,
} from "@prisma/client";
import {
  allocateCatalogNumbers,
  canonicalSourceUrl,
  contentHash,
  parsedAtDate,
  POLYAKOV_BASE_URL,
  POLYAKOV_REVIEW_RECORD_COUNT,
  POLYAKOV_SOURCE_KEY,
  parsePolyakovReview,
  toAnswerFormat,
  toPrismaDifficulty,
  topicSlug,
  type PolyakovReviewRecord,
} from "./polyakov-review-import-core";

const DEFAULT_INPUT_FILE = path.resolve(
  process.cwd(),
  "scripts/scraper/data/review/polyakov-review.json",
);

interface CliOptions {
  inputFile: string;
  apply: boolean;
  help: boolean;
}

interface ImportSummary {
  created: number;
  unchanged: number;
  firstCatalogNumber: number | null;
  lastCatalogNumber: number | null;
}

function usage(): string {
  return [
    "Usage: npm run db:import:polyakov-review -- [--dry-run | --apply] [--file PATH]",
    "",
    "  --dry-run   Validate the 170-record task-1 JSON only; this is the default.",
    "  --apply     Insert new records as DRAFT. Requires an explicit DATABASE_URL.",
    "  --file      Read a different review JSON file (default: scripts/scraper/data/review/polyakov-review.json).",
    "  --help      Show this help.",
    "",
    "This importer never publishes records and never downloads source media.",
  ].join("\n");
}

function parseArgs(args: string[]): CliOptions {
  let inputFile = DEFAULT_INPUT_FILE;
  let apply = false;
  let modeWasSet = false;
  let help = false;

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--help" || arg === "-h") {
      help = true;
      continue;
    }
    if (arg === "--apply" || arg === "--dry-run") {
      if (modeWasSet) throw new Error("Choose only one of --apply or --dry-run.");
      modeWasSet = true;
      apply = arg === "--apply";
      continue;
    }
    if (arg === "--file") {
      const value = args[index + 1];
      if (!value || value.startsWith("--")) throw new Error("--file requires a path.");
      inputFile = path.resolve(process.cwd(), value);
      index += 1;
      continue;
    }
    throw new Error(`Unknown argument: ${arg}`);
  }

  return { inputFile, apply, help };
}

function loadDatabaseUrl(): string {
  try {
    loadEnvFile(".env");
  } catch (error) {
    if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) throw error;
  }

  const value = process.env.DATABASE_URL?.trim();
  if (!value) {
    throw new Error(
      "--apply requires DATABASE_URL to be explicitly set in the environment or .env; no default/local target is assumed.",
    );
  }
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("DATABASE_URL must be an explicit PostgreSQL connection URL.");
  }
  if (url.protocol !== "postgres:" && url.protocol !== "postgresql:") {
    throw new Error("DATABASE_URL must use the postgres:// or postgresql:// scheme.");
  }
  return value;
}

function readJsonText(text: string, filePath: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`Could not parse JSON from ${filePath}: ${detail}`);
  }
}

function metadataFor(record: PolyakovReviewRecord): Prisma.InputJsonObject {
  return {
    sourceKey: record.source,
    sourceTaskId: record.source_task_id ?? record.external_id,
    sourceCatalogNumber: record.catalog_number,
    sourcePageUrl: record.source_page_url ?? POLYAKOV_BASE_URL,
    variantLabel: record.variant_label ?? null,
    variantType: record.variant_type ?? null,
    imageUrl: record.image_url ?? null,
    mediaRefs: record.media_refs.map((reference) => ({
      kind: reference.kind,
      filename: reference.filename,
      savedPath: reference.saved_path,
      sourcePath: reference.source_path,
      sourceUrl: reference.source_url,
      alt: reference.alt ?? null,
    })),
    parsedAt: record.parsed_at ?? null,
    rawHtmlIncluded: false,
    publicationReview: "PENDING",
  };
}

function answerFormatEnum(record: PolyakovReviewRecord): AnswerFormat {
  const value = toAnswerFormat(record.answer, record.condition);
  if (value === "CODE") return AnswerFormat.CODE;
  if (value === "INTEGER") return AnswerFormat.INTEGER;
  if (value === "DECIMAL") return AnswerFormat.DECIMAL;
  return AnswerFormat.TEXT;
}

function difficultyEnum(record: PolyakovReviewRecord): Difficulty {
  const value = toPrismaDifficulty(record.difficulty);
  if (value === "BASIC") return Difficulty.BASIC;
  if (value === "ADVANCED") return Difficulty.ADVANCED;
  return Difficulty.STANDARD;
}

function matchingExistingRecord(
  matches: Array<{
    id: string;
    externalId: string | null;
    canonicalUrl: string;
    contentHash: string;
    task: { id: string; status: TaskPublicationStatus; catalogNumber: number | null };
  }>,
  record: PolyakovReviewRecord,
  sourceUrl: string,
) {
  const byExternalId = matches.filter((match) => match.externalId === record.external_id);
  const byCanonicalUrl = matches.filter((match) => match.canonicalUrl === sourceUrl);
  if (byExternalId.length > 1 || byCanonicalUrl.length > 1) {
    throw new Error(`Database contains ambiguous source rows for external_id=${record.external_id}.`);
  }
  const byId = byExternalId[0];
  const byUrl = byCanonicalUrl[0];
  if (byId && byUrl && byId.id !== byUrl.id) {
    throw new Error(`Database identity conflict for external_id=${record.external_id}.`);
  }
  const existing = byId ?? byUrl;
  if (existing && existing.externalId !== record.external_id) {
    throw new Error(`Source URL ${sourceUrl} is already assigned to another external ID.`);
  }
  return existing;
}

async function importAsDrafts(
  db: PrismaClient,
  records: PolyakovReviewRecord[],
): Promise<ImportSummary> {
  return db.$transaction(async (tx) => {
    const source = await tx.source.upsert({
      where: { key: POLYAKOV_SOURCE_KEY },
      update: {},
      create: {
        key: POLYAKOV_SOURCE_KEY,
        displayName: "К. Ю. Поляков — задания ЕГЭ",
        baseUrl: POLYAKOV_BASE_URL,
        crawlApproved: false,
      },
    });

    const taskType = await tx.taskType.upsert({
      where: { number: 1 },
      update: {},
      create: {
        number: 1,
        slug: "task-1",
        title: "Задание №1",
        description: "Задание типа 1 ЕГЭ по информатике",
      },
    });

    const canonicalUrls = records.map(canonicalSourceUrl);
    const externalIds = records.map((record) => record.external_id);
    const existingRecords = await tx.taskSource.findMany({
      where: {
        sourceId: source.id,
        OR: [
          { externalId: { in: externalIds } },
          { canonicalUrl: { in: canonicalUrls } },
        ],
      },
      select: {
        id: true,
        externalId: true,
        canonicalUrl: true,
        contentHash: true,
        task: {
          select: {
            id: true,
            status: true,
            catalogNumber: true,
          },
        },
      },
    });

    const newRecords: Array<{ record: PolyakovReviewRecord; sourceUrl: string; hash: string }> = [];
    let unchanged = 0;
    for (const [index, record] of records.entries()) {
      const sourceUrl = canonicalUrls[index];
      if (!sourceUrl) throw new Error(`Missing canonical URL for external_id=${record.external_id}.`);
      const existing = matchingExistingRecord(existingRecords, record, sourceUrl);
      const hash = contentHash(record);
      if (existing) {
        if (existing.contentHash !== hash) {
          throw new Error(
            `Existing record ${record.external_id} has changed source content. Nothing was written; review it manually before re-importing.`,
          );
        }
        unchanged += 1;
        continue;
      }
      newRecords.push({ record, sourceUrl, hash });
    }

    const catalogRows = newRecords.length > 0
      ? await tx.task.findMany({ select: { catalogNumber: true } })
      : [];
    const catalogNumbers = allocateCatalogNumbers(
      catalogRows.map((row) => row.catalogNumber),
      newRecords.length,
    );
    let firstCatalogNumber: number | null = null;
    let lastCatalogNumber: number | null = null;

    for (const [index, item] of newRecords.entries()) {
      const catalogNumber = catalogNumbers[index];
      if (catalogNumber === undefined) throw new Error("Could not assign an internal catalog number.");
      firstCatalogNumber ??= catalogNumber;
      lastCatalogNumber = catalogNumber;

      const record = item.record;
      const task = await tx.task.create({
        data: {
          taskTypeId: taskType.id,
          catalogNumber,
          statement: record.condition,
          imageUrl: record.image_url ?? null,
          answerFormat: answerFormatEnum(record),
          expectedAnswer: record.answer ?? null,
          difficulty: difficultyEnum(record),
          status: TaskPublicationStatus.DRAFT,
        },
        select: { id: true },
      });

      const topicName = record.topic?.trim();
      if (topicName) {
        const topic = await tx.topic.upsert({
          where: { name: topicName },
          update: {},
          create: { name: topicName, slug: topicSlug(topicName) },
          select: { id: true },
        });
        await tx.taskTopic.create({ data: { taskId: task.id, topicId: topic.id } });
      }

      await tx.taskSource.create({
        data: {
          taskId: task.id,
          sourceId: source.id,
          canonicalUrl: item.sourceUrl,
          externalId: record.external_id,
          officialAnswer: record.answer ?? null,
          rightsStatus: RightsStatus.UNKNOWN,
          contentHash: item.hash,
          adapterMetadata: metadataFor(record),
          fetchedAt: parsedAtDate(record),
        },
      });
    }

    return {
      created: newRecords.length,
      unchanged,
      firstCatalogNumber,
      lastCatalogNumber,
    };
  }, {
    isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    maxWait: 10_000,
    timeout: 120_000,
  });
}

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log(usage());
    return;
  }

  const inputText = await readFile(options.inputFile, "utf8");
  const records = parsePolyakovReview(readJsonText(inputText, options.inputFile));
  const images = records.filter((record) => Boolean(record.image_url)).length;
  const answers = records.filter((record) => Boolean(record.answer)).length;

  if (!options.apply) {
    console.log(
      `Validated ${records.length} Polyakov task-1 records; images=${images}; answers=${answers}; missing_answers=${records.length - answers}. No database connection or writes were made.`,
    );
    console.log("Review rights and set DATABASE_URL before running with --apply; imported rows will remain DRAFT.");
    return;
  }

  loadDatabaseUrl();
  const { prisma } = await import("../src/lib/db");
  try {
    const summary = await importAsDrafts(prisma, records);
    console.log(
      `Polyakov review import complete: created=${summary.created}, unchanged=${summary.unchanged}, official_task=1, new_catalog_numbers=${summary.firstCatalogNumber ?? "none"}${summary.lastCatalogNumber !== null && summary.firstCatalogNumber !== null ? `-${summary.lastCatalogNumber}` : ""}.`,
    );
    console.log("All new rows are DRAFT with RightsStatus.UNKNOWN. The importer never publishes tasks.");
  } finally {
    await prisma.$disconnect();
  }
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : "";
if (invokedPath && invokedPath === fileURLToPath(import.meta.url)) {
  void main().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`Polyakov review import failed: ${message}`);
    process.exitCode = 1;
  });
}

export { parseArgs, usage };
