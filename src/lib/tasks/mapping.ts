import type { Difficulty as PrismaDifficulty, AnswerFormat as PrismaAnswerFormat } from "@prisma/client";
import type { Difficulty } from "@/lib/tasks/types";

export function toUiDifficulty(value: PrismaDifficulty): Difficulty {
  switch (value) {
    case "BASIC": return "easy";
    case "ADVANCED": return "hard";
    default: return "medium";
  }
}

export function toPrismaDifficulty(value: Difficulty): PrismaDifficulty {
  switch (value) {
    case "easy": return "BASIC";
    case "hard": return "ADVANCED";
    default: return "STANDARD";
  }
}

export function toUiAnswerFormat(value: PrismaAnswerFormat) {
  return value;
}
