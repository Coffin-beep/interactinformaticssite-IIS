import tasksJson from "../../../scripts/scraper/data/authored_tasks.json";
import type { AnswerFormat, Difficulty, PublicTask } from "@/lib/tasks/types";

interface AuthoredTask {
  source: string;
  external_id: string;
  task_number: number;
  topic: string | null;
  difficulty: Difficulty;
  condition: string;
  answer: string | null;
  solution_draft: string | null;
}

const authoredTasks = tasksJson as AuthoredTask[];

function answerFormat(answer: string | null, condition: string): AnswerFormat {
  if (/напишите\s+(?:программу|код)|составьте\s+программу/i.test(condition)) return "CODE";
  if (answer && /^-?\d+$/.test(answer.trim())) return "INTEGER";
  if (answer && /^-?\d+[.,]\d+$/.test(answer.trim())) return "DECIMAL";
  return "TEXT";
}

export const fixtureTasks: Array<PublicTask & { answer: string | null; solutionDraft: string | null; source: string }> = authoredTasks
  .filter((task) => task.source === "original")
  .map((task, index) => ({
    id: task.external_id,
    taskNumber: task.task_number,
    catalogNumber: index + 1,
    topic: task.topic,
    topics: task.topic ? [task.topic] : [],
    difficulty: task.difficulty,
    condition: task.condition,
    imageUrl: null,
    answerFormat: answerFormat(task.answer, task.condition),
    isDemo: false,
    isOriginal: true,
    answer: task.answer,
    solutionDraft: task.solution_draft,
    source: task.source,
  }));

export function fixtureTaskById(id: string) {
  return fixtureTasks.find((task) => task.id === id) ?? null;
}

export function fixtureTopics(): string[] {
  return [...new Set(fixtureTasks.flatMap((task) => task.topics))].sort((a, b) => a.localeCompare(b, "ru"));
}
