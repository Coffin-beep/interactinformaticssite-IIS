import { createHash } from "node:crypto";
import { z } from "zod";

export const POLYAKOV_SOURCE_KEY = "kpolyakov";
export const POLYAKOV_BASE_URL = "https://kpolyakov.spb.ru/school/ege.htm";
export const POLYAKOV_HOST = "kpolyakov.spb.ru";
export const POLYAKOV_REVIEW_RECORD_COUNT = 170;
const POSTGRES_INT_MAX = 2_147_483_647;

const nullableText = (max: number) => z.string().trim().max(max).nullable().optional();

const MediaReferenceSchema = z.object({
  kind: z.enum(["image", "file"]).default("image"),
  filename: z.string().trim().min(1).max(255),
  saved_path: z.string().max(2000),
  source_path: z.string().max(2000),
  source_url: z.string().max(2000),
  alt: nullableText(500),
}).strict();

const ReviewRecordSchema = z.object({
  source: z.literal(POLYAKOV_SOURCE_KEY),
  external_id: z.string().trim().min(1).max(2000),
  source_task_id: nullableText(200),
  source_page_url: nullableText(2000),
  catalog_number: z.number().int().positive().max(POSTGRES_INT_MAX),
  task_number: z.number().int().min(1).max(27),
  topic: nullableText(250),
  variant_label: nullableText(300),
  variant_type: nullableText(120),
  image_url: nullableText(2000),
  media_refs: z.array(MediaReferenceSchema).max(30).default([]),
  difficulty: z.enum(["easy", "medium", "hard"]).default("medium"),
  condition: z.string().trim().min(1).max(100_000),
  answer: nullableText(10_000),
  solution_draft: nullableText(50_000),
  raw_html: nullableText(20_000),
  parsed_at: z.string().max(100).refine((value) => Number.isFinite(Date.parse(value)), "must be a valid date").optional(),
}).strict();

export type PolyakovReviewRecord = z.infer<typeof ReviewRecordSchema>;

function allowedPolyakovUrl(value: string, fieldName: string): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${fieldName} must be an absolute HTTPS URL: ${value}`);
  }
  if (
    url.protocol !== "https:" ||
    url.hostname.toLocaleLowerCase("en-US") !== POLYAKOV_HOST ||
    url.port.length > 0 ||
    url.username.length > 0 ||
    url.password.length > 0
  ) {
    throw new Error(`${fieldName} must use HTTPS on ${POLYAKOV_HOST}: ${value}`);
  }
  return url;
}

/**
 * Validate the private review export before any database connection is opened.
 * Missing answers and missing images are explicitly accepted and remain null.
 */
export function parsePolyakovReview(input: unknown): PolyakovReviewRecord[] {
  const parsed = z.array(ReviewRecordSchema).safeParse(input);
  if (!parsed.success) {
    const problems = parsed.error.issues
      .slice(0, 12)
      .map((issue) => `${issue.path.join(".") || "records"}: ${issue.message}`)
      .join("; ");
    const suffix = parsed.error.issues.length > 12 ? `; and ${parsed.error.issues.length - 12} more issue(s)` : "";
    throw new Error(`Polyakov review JSON validation failed: ${problems}${suffix}`);
  }

  const records = parsed.data;
  if (records.length !== POLYAKOV_REVIEW_RECORD_COUNT) {
    throw new Error(
      `Expected exactly ${POLYAKOV_REVIEW_RECORD_COUNT} records for official task 1; received ${records.length}.`,
    );
  }

  const externalIds = new Set<string>();
  const catalogNumbers = new Set<number>();
  for (const [index, record] of records.entries()) {
    const row = index + 1;
    if (record.task_number !== 1) {
      throw new Error(`Record ${row} has official task_number=${record.task_number}; only task 1 is accepted.`);
    }
    if (externalIds.has(record.external_id)) {
      throw new Error(`Duplicate Polyakov external_id "${record.external_id}".`);
    }
    externalIds.add(record.external_id);

    if (catalogNumbers.has(record.catalog_number)) {
      throw new Error(`Duplicate source catalog_number ${record.catalog_number}.`);
    }
    catalogNumbers.add(record.catalog_number);

    if (record.source_page_url) allowedPolyakovUrl(record.source_page_url, `record ${row} source_page_url`);
    if (record.image_url) allowedPolyakovUrl(record.image_url, `record ${row} image_url`);
    for (const [mediaIndex, reference] of record.media_refs.entries()) {
      if (reference.source_url) {
        allowedPolyakovUrl(reference.source_url, `record ${row} media_refs[${mediaIndex}].source_url`);
      }
    }
  }

  return records;
}

export function canonicalSourceUrl(record: PolyakovReviewRecord): string {
  const url = record.source_page_url
    ? allowedPolyakovUrl(record.source_page_url, "source_page_url")
    : new URL(POLYAKOV_BASE_URL);
  url.hash = `variant=${encodeURIComponent(record.external_id)}`;
  return url.toString();
}

function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .sort(([left], [right]) => left.localeCompare(right));
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${stableJson(item)}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

export function contentHash(record: PolyakovReviewRecord): string {
  const canonicalContent = {
    condition: record.condition,
    answer: record.answer ?? null,
    topic: record.topic ?? null,
    difficulty: record.difficulty,
    imageUrl: record.image_url ?? null,
    sourceTaskId: record.source_task_id ?? null,
    variantLabel: record.variant_label ?? null,
    variantType: record.variant_type ?? null,
    mediaRefs: record.media_refs.map((reference) => ({
      ...reference,
      alt: reference.alt ?? null,
    })),
  };
  return createHash("sha256").update(stableJson(canonicalContent)).digest("hex");
}

export function toAnswerFormat(answer: string | null | undefined, condition: string): "TEXT" | "INTEGER" | "DECIMAL" | "CODE" {
  if (/напишите\s+(?:программу|код)|составьте\s+программу/i.test(condition)) return "CODE";
  if (answer && /^-?\d+$/.test(answer.trim())) return "INTEGER";
  if (answer && /^-?\d+[.,]\d+$/.test(answer.trim())) return "DECIMAL";
  return "TEXT";
}

export function toPrismaDifficulty(difficulty: PolyakovReviewRecord["difficulty"]): "BASIC" | "STANDARD" | "ADVANCED" {
  if (difficulty === "easy") return "BASIC";
  if (difficulty === "hard") return "ADVANCED";
  return "STANDARD";
}

export function topicSlug(name: string): string {
  const transliteration: Record<string, string> = {
    а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "yo", ж: "zh",
    з: "z", и: "i", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o",
    п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "kh", ц: "ts",
    ч: "ch", ш: "sh", щ: "shch", ы: "y", э: "e", ю: "yu", я: "ya",
  };
  const latin = [...name.toLocaleLowerCase("ru-RU")]
    .map((character) => transliteration[character] ?? character)
    .join("");
  const base = latin
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "topic";
  const digest = createHash("sha256").update(name).digest("hex").slice(0, 8);
  return `${base}-${digest}`;
}

export function allocateCatalogNumbers(existingNumbers: readonly (number | null)[], count: number): number[] {
  if (!Number.isSafeInteger(count) || count < 0) throw new Error("Catalog number count must be a non-negative integer.");
  const maxExisting = existingNumbers.reduce<number>((max, value) => {
    if (value === null) return max;
    if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1 || value > POSTGRES_INT_MAX) {
      throw new Error(`Invalid existing catalog number: ${value}`);
    }
    return Math.max(max, value);
  }, 0);
  if (maxExisting + count > POSTGRES_INT_MAX) {
    throw new Error("Cannot allocate catalog numbers: PostgreSQL Int range would be exceeded.");
  }
  return Array.from({ length: count }, (_, index) => maxExisting + index + 1);
}

export function parsedAtDate(record: PolyakovReviewRecord): Date {
  if (!record.parsed_at) return new Date();
  const date = new Date(record.parsed_at);
  if (Number.isNaN(date.getTime())) throw new Error(`Invalid parsed_at for external_id=${record.external_id}.`);
  return date;
}
