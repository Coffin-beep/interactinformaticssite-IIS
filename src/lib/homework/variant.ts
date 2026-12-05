import { randomInt } from "node:crypto";

export const EGE_TASK_COUNT = 27;
export const EGE_TASK_NUMBERS = Array.from({ length: EGE_TASK_COUNT }, (_, index) => index + 1);

export interface EgeTaskCandidate {
  id: string;
  taskNumber: number;
}

export class MissingEgeTaskNumbersError extends Error {
  constructor(public readonly missingNumbers: number[]) {
    super(`Нет опубликованных заданий для официальных номеров: ${missingNumbers.join(", ")}.`);
    this.name = "MissingEgeTaskNumbersError";
  }
}

/**
 * Build a complete EGE variant by choosing exactly one published task for each
 * official number from 1 through 27. If several tasks are available for a
 * number, one is selected at random.
 */
export function selectFullEgeVariant(
  candidates: readonly EgeTaskCandidate[],
  chooseIndex: (length: number) => number = (length) => randomInt(length),
): string[] {
  const byNumber = new Map<number, EgeTaskCandidate[]>();
  const seenPairs = new Set<string>();

  for (const candidate of candidates) {
    if (!Number.isInteger(candidate.taskNumber) || candidate.taskNumber < 1 || candidate.taskNumber > EGE_TASK_COUNT) {
      continue;
    }
    const pairKey = `${candidate.taskNumber}\u0000${candidate.id}`;
    if (seenPairs.has(pairKey)) continue;
    seenPairs.add(pairKey);
    const group = byNumber.get(candidate.taskNumber) ?? [];
    group.push(candidate);
    byNumber.set(candidate.taskNumber, group);
  }

  const missingNumbers = EGE_TASK_NUMBERS.filter((number) => !byNumber.get(number)?.length);
  if (missingNumbers.length) throw new MissingEgeTaskNumbersError(missingNumbers);

  return EGE_TASK_NUMBERS.map((number) => {
    const group = byNumber.get(number);
    if (!group?.length) throw new MissingEgeTaskNumbersError([number]);
    const index = chooseIndex(group.length);
    if (!Number.isInteger(index) || index < 0 || index >= group.length) {
      throw new Error("Variant random selector returned an invalid task index.");
    }
    const selected = group[index];
    if (!selected) throw new Error(`Could not select a task for official number ${number}.`);
    return selected.id;
  });
}
