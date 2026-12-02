import assert from "node:assert/strict";
import { test } from "node:test";
import {
  allocateCatalogNumbers,
  canonicalSourceUrl,
  contentHash,
  parsePolyakovReview,
  POLYAKOV_REVIEW_RECORD_COUNT,
  type PolyakovReviewRecord,
} from "../scripts/polyakov-review-import-core";

function makeRecord(index: number): PolyakovReviewRecord {
  return {
    source: "kpolyakov",
    external_id: String(9000 + index),
    source_task_id: String(9000 + index),
    source_page_url: "https://kpolyakov.spb.ru/school/ege/gen.php?action=viewAllEgeNo&egeId=1",
    catalog_number: index + 1,
    task_number: 1,
    topic: "Графы",
    variant_label: null,
    variant_type: "graph-distance",
    image_url: null,
    media_refs: [],
    difficulty: "medium",
    condition: `Вариант ${index + 1}. Определите длину пути по таблице дорог.`,
    answer: null,
    solution_draft: null,
    raw_html: null,
    parsed_at: "2026-11-28T12:00:00Z",
  };
}

function validReview(): PolyakovReviewRecord[] {
  return Array.from({ length: POLYAKOV_REVIEW_RECORD_COUNT }, (_, index) => makeRecord(index));
}

test("validates the exact 170-record task-1 review export and allows missing answers/images", () => {
  const input = validReview();
  input[0] = { ...input[0]!, image_url: null, answer: null };

  const parsed = parsePolyakovReview(input);

  assert.equal(parsed.length, 170);
  assert.equal(parsed[0]?.image_url, null);
  assert.equal(parsed[0]?.answer, null);
});

test("rejects a wrong record count, official number, duplicate source ID, or duplicate source catalog number", () => {
  assert.throws(() => parsePolyakovReview(validReview().slice(0, 169)), /Expected exactly 170 records/);

  const wrongTaskNumber = validReview();
  wrongTaskNumber[0] = { ...wrongTaskNumber[0]!, task_number: 2 };
  assert.throws(() => parsePolyakovReview(wrongTaskNumber), /only task 1 is accepted/);

  const duplicateExternalId = validReview();
  duplicateExternalId[1] = { ...duplicateExternalId[1]!, external_id: duplicateExternalId[0]!.external_id };
  assert.throws(() => parsePolyakovReview(duplicateExternalId), /Duplicate Polyakov external_id/);

  const duplicateCatalogNumber = validReview();
  duplicateCatalogNumber[1] = { ...duplicateCatalogNumber[1]!, catalog_number: duplicateCatalogNumber[0]!.catalog_number };
  assert.throws(() => parsePolyakovReview(duplicateCatalogNumber), /Duplicate source catalog_number/);
});

test("accepts only HTTPS Polyakov source and image URLs", () => {
  const offHostImage = validReview();
  offHostImage[0] = { ...offHostImage[0]!, image_url: "https://example.org/image.png" };
  assert.throws(() => parsePolyakovReview(offHostImage), /image_url must use HTTPS on kpolyakov\.spb\.ru/);

  const insecurePage = validReview();
  insecurePage[0] = { ...insecurePage[0]!, source_page_url: "http://kpolyakov.spb.ru/task/1" };
  assert.throws(() => parsePolyakovReview(insecurePage), /source_page_url must use HTTPS/);
});

test("canonical URLs are stable and unique per source variation", () => {
  const first = makeRecord(0);
  const second = { ...first, external_id: "9001", source_task_id: "9001" };

  assert.equal(
    canonicalSourceUrl(first),
    "https://kpolyakov.spb.ru/school/ege/gen.php?action=viewAllEgeNo&egeId=1#variant=9000",
  );
  assert.notEqual(canonicalSourceUrl(first), canonicalSourceUrl(second));
});

test("content hash covers content but not scrape timestamp; new global internal numbers avoid collisions", () => {
  const original = makeRecord(0);
  const later = { ...original, parsed_at: "2026-11-29T12:00:00Z" };
  const updatedImage = { ...original, image_url: "https://kpolyakov.spb.ru/cms/images/9000.gif" };

  assert.equal(contentHash(original), contentHash(later));
  assert.notEqual(contentHash(original), contentHash(updatedImage));
  assert.deepEqual(allocateCatalogNumbers([1, 2, 10, null], 3), [11, 12, 13]);
  assert.deepEqual(allocateCatalogNumbers([], 2), [1, 2]);
});
