import { AnswerFormat, Difficulty as PrismaDifficulty, Prisma, TaskPublicationStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { fixtureTaskById, fixtureTasks, fixtureTopics } from "@/lib/tasks/fixture";
import { toPrismaDifficulty, toUiDifficulty } from "@/lib/tasks/mapping";
import type { Difficulty, HomeStats, PublicTask, TaskFilters, TaskPageResult } from "@/lib/tasks/types";

function toPublicTask(task: {
  id: string;
  taskType: { number: number };
  difficulty: PrismaDifficulty;
  statement: string;
  answerFormat: AnswerFormat;
  topicLinks: Array<{ topic: { name: string } }>;
  sourceRecords?: Array<{ source: { key: string } }>;
}): PublicTask {
  const topics = task.topicLinks.map((link) => link.topic.name);
  const isDemo = task.sourceRecords?.some((record) => record.source.key === "mock") ?? false;
  return {
    id: task.id,
    taskNumber: task.taskType.number,
    topic: topics[0] ?? null,
    topics,
    difficulty: toUiDifficulty(task.difficulty),
    condition: task.statement,
    answerFormat: task.answerFormat,
    isDemo,
  };
}

function matchesFilters(
  task: (typeof fixtureTasks)[number],
  filters: TaskFilters,
): boolean {
  if (filters.taskNumber && task.taskNumber !== filters.taskNumber) return false;
  if (filters.topic && !task.topics.includes(filters.topic)) return false;
  if (filters.difficulty && task.difficulty !== filters.difficulty) return false;
  return true;
}

function fixturePage(filters: TaskFilters): TaskPageResult {
  const page = Math.max(1, filters.page ?? 1);
  const limit = Math.max(1, Math.min(50, filters.limit ?? 12));
  const filtered = fixtureTasks.filter((task) => matchesFilters(task, filters));
  const start = (page - 1) * limit;
  return {
    tasks: filtered.slice(start, start + limit).map(({ answer: _answer, source: _source, solutionDraft: _solutionDraft, ...task }) => task),
    total: filtered.length,
    page,
    limit,
    topics: fixtureTopics(),
    source: "fixture",
  };
}

export async function listTasks(filters: TaskFilters = {}): Promise<TaskPageResult> {
  if (!process.env.DATABASE_URL) return fixturePage(filters);
  const page = Math.max(1, filters.page ?? 1);
  const limit = Math.max(1, Math.min(50, filters.limit ?? 12));
  const where: Prisma.TaskWhereInput = { status: TaskPublicationStatus.PUBLISHED };
  if (filters.taskNumber) where.taskType = { number: filters.taskNumber };
  if (filters.topic) where.topicLinks = { some: { topic: { name: filters.topic } } };
  if (filters.difficulty) where.difficulty = toPrismaDifficulty(filters.difficulty);

  try {
    const [rows, total, topicRows] = await Promise.all([
      prisma.task.findMany({
        where,
        select: {
          id: true,
          statement: true,
          difficulty: true,
          answerFormat: true,
          taskType: { select: { number: true } },
          topicLinks: { select: { topic: { select: { name: true } } } },
          sourceRecords: { select: { source: { select: { key: true } } } },
        },
        orderBy: [{ taskType: { number: "asc" } }, { createdAt: "desc" }, { id: "asc" }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.task.count({ where }),
      prisma.topic.findMany({
        where: { taskLinks: { some: { task: { status: TaskPublicationStatus.PUBLISHED } } } },
        select: { name: true },
        orderBy: { name: "asc" },
      }),
    ]);
    return {
      tasks: rows.map(toPublicTask),
      total,
      page,
      limit,
      topics: topicRows.map((topic) => topic.name),
      source: "database",
    };
  } catch (error) {
    console.warn("Task database unavailable; using the local fixture.", errorMessage(error));
    return fixturePage(filters);
  }
}

export interface TaskDetail extends PublicTask {
  solution: string | null;
}

function solutionToText(value: Prisma.JsonValue | null | undefined): string | null {
  if (typeof value === "string") return value;
  if (!Array.isArray(value)) return null;
  const lines = value.flatMap((step) => {
    if (!step || typeof step !== "object" || Array.isArray(step)) return [];
    const explanation = step.explanation;
    const title = step.title;
    const text = typeof explanation === "string" ? explanation : "";
    if (!text) return [];
    return [typeof title === "string" && title !== "Разбор" ? `${title}\n${text}` : text];
  });
  return lines.join("\n\n") || null;
}

function getFixtureTaskDetail(id: string): TaskDetail | null {
  const fixture = fixtureTaskById(id);
  if (!fixture) return null;
  const { answer: _answer, source: _source, solutionDraft, ...publicTask } = fixture;
  return { ...publicTask, solution: solutionDraft };
}

export async function getPublicTaskById(id: string): Promise<TaskDetail | null> {
  if (!process.env.DATABASE_URL) return getFixtureTaskDetail(id);
  try {
    const row = await prisma.task.findFirst({
      where: { id, status: TaskPublicationStatus.PUBLISHED },
      select: {
        id: true,
        statement: true,
        difficulty: true,
        answerFormat: true,
        taskType: { select: { number: true } },
        topicLinks: { select: { topic: { select: { name: true } } } },
        sourceRecords: { select: { source: { select: { key: true } } } },
        solutions: {
          where: { status: "PUBLISHED" },
          orderBy: { version: "desc" },
          take: 1,
          select: { steps: true },
        },
      },
    });
    if (row) {
      return {
        ...toPublicTask(row),
        solution: solutionToText(row.solutions[0]?.steps),
      };
    }
  } catch (error) {
    console.warn("Task detail database unavailable; checking the local fixture.", errorMessage(error));
  }

  return getFixtureTaskDetail(id);
}

export interface CheckableTask {
  id: string;
  taskNumber: number;
  topic: string | null;
  expectedAnswer: string | null;
  isDatabaseRecord: boolean;
}

function getFixtureTaskForCheck(id: string): CheckableTask | null {
  const fixture = fixtureTaskById(id);
  if (!fixture) return null;
  return {
    id: fixture.id,
    taskNumber: fixture.taskNumber,
    topic: fixture.topic,
    expectedAnswer: fixture.answer,
    isDatabaseRecord: false,
  };
}

export async function getTaskForCheck(id: string): Promise<CheckableTask | null> {
  if (!process.env.DATABASE_URL) return getFixtureTaskForCheck(id);
  try {
    const task = await prisma.task.findFirst({
      where: { id, status: TaskPublicationStatus.PUBLISHED },
      select: {
        id: true,
        expectedAnswer: true,
        taskType: { select: { number: true } },
        topicLinks: { select: { topic: { select: { name: true } } } },
      },
    });
    if (task) {
      return {
        id: task.id,
        taskNumber: task.taskType.number,
        topic: task.topicLinks[0]?.topic.name ?? null,
        expectedAnswer: task.expectedAnswer,
        isDatabaseRecord: true,
      };
    }
  } catch (error) {
    console.warn("Could not read task answer from database; using a demo fixture.", errorMessage(error));
  }

  return getFixtureTaskForCheck(id);
}

function getFixtureHomeStats(): HomeStats {
  return {
    taskCount: fixtureTasks.length,
    topicCount: fixtureTopics().length,
    taskTypeCount: new Set(fixtureTasks.map((task) => task.taskNumber)).size,
    demoTaskCount: fixtureTasks.length,
    source: "fixture",
  };
}

export async function getHomeStats(): Promise<HomeStats> {
  if (!process.env.DATABASE_URL) return getFixtureHomeStats();
  try {
    const [taskCount, topicCount, taskTypeCount, demoTaskCount] = await Promise.all([
      prisma.task.count({ where: { status: TaskPublicationStatus.PUBLISHED } }),
      prisma.topic.count({ where: { taskLinks: { some: { task: { status: TaskPublicationStatus.PUBLISHED } } } } }),
      prisma.taskType.count({ where: { tasks: { some: { status: TaskPublicationStatus.PUBLISHED } } } }),
      prisma.task.count({
        where: {
          status: TaskPublicationStatus.PUBLISHED,
          sourceRecords: { some: { source: { key: "mock" } } },
        },
      }),
    ]);
    return { taskCount, topicCount, taskTypeCount, demoTaskCount, source: "database" };
  } catch {
    return getFixtureHomeStats();
  }
}

export function parseDifficulty(value: string | null): Difficulty | undefined {
  if (value === "easy" || value === "medium" || value === "hard") return value;
  return undefined;
}

function errorMessage(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  return error.message.trim() || error.name;
}
