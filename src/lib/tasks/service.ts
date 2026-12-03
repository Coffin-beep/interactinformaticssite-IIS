import { AnswerFormat, Difficulty as PrismaDifficulty, Prisma, TaskPublicationStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { fixtureTaskById, fixtureTasks, fixtureTopics } from "@/lib/tasks/fixture";
import { toPrismaDifficulty, toUiDifficulty } from "@/lib/tasks/mapping";
import type { Difficulty, HomeStats, PublicTask, TaskFilters, TaskPageResult } from "@/lib/tasks/types";

function safeImageUrl(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password) return null;
    return url.toString();
  } catch {
    return null;
  }
}

function toPublicTask(task: {
  id: string;
  catalogNumber: number | null;
  imageUrl: string | null;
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
    catalogNumber: task.catalogNumber,
    topic: topics[0] ?? null,
    topics,
    difficulty: toUiDifficulty(task.difficulty),
    condition: task.statement,
    imageUrl: safeImageUrl(task.imageUrl),
    answerFormat: task.answerFormat,
    isDemo,
  };
}

function matchesFilters(
  task: (typeof fixtureTasks)[number],
  filters: TaskFilters,
): boolean {
  if (filters.taskNumber && task.taskNumber !== filters.taskNumber) return false;
  if (filters.catalogNumber && task.catalogNumber !== filters.catalogNumber) return false;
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
    catalogNumbers: [...new Set(fixtureTasks.flatMap((task) => task.catalogNumber === null ? [] : [task.catalogNumber]))]
      .sort((left, right) => left - right),
    source: "fixture",
  };
}

export async function listTasks(filters: TaskFilters = {}): Promise<TaskPageResult> {
  if (!process.env.DATABASE_URL) return fixturePage(filters);
  const page = Math.max(1, filters.page ?? 1);
  const limit = Math.max(1, Math.min(50, filters.limit ?? 12));
  const where: Prisma.TaskWhereInput = { status: TaskPublicationStatus.PUBLISHED };
  if (filters.taskNumber) where.taskType = { number: filters.taskNumber };
  if (filters.catalogNumber) where.catalogNumber = filters.catalogNumber;
  if (filters.topic) where.topicLinks = { some: { topic: { name: filters.topic } } };
  if (filters.difficulty) where.difficulty = toPrismaDifficulty(filters.difficulty);

  try {
    const [rows, total, topicRows, catalogNumberRows] = await Promise.all([
      prisma.task.findMany({
        where,
        select: {
          id: true,
          catalogNumber: true,
          imageUrl: true,
          statement: true,
          difficulty: true,
          answerFormat: true,
          taskType: { select: { number: true } },
          topicLinks: { select: { topic: { select: { name: true } } } },
          sourceRecords: { select: { source: { select: { key: true } } } },
        },
        orderBy: [
          { taskType: { number: "asc" } },
          { catalogNumber: "asc" },
          { createdAt: "desc" },
          { id: "asc" },
        ],
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.task.count({ where }),
      prisma.topic.findMany({
        where: { taskLinks: { some: { task: { status: TaskPublicationStatus.PUBLISHED } } } },
        select: { name: true },
        orderBy: { name: "asc" },
      }),
      prisma.task.findMany({
        where: { status: TaskPublicationStatus.PUBLISHED, catalogNumber: { not: null } },
        select: { catalogNumber: true },
        distinct: ["catalogNumber"],
        orderBy: { catalogNumber: "asc" },
      }),
    ]);
    return {
      tasks: rows.map(toPublicTask),
      total,
      page,
      limit,
      topics: topicRows.map((topic) => topic.name),
      catalogNumbers: catalogNumberRows.flatMap((row) => row.catalogNumber === null ? [] : [row.catalogNumber]),
      source: "database",
    };
  } catch (error) {
    console.warn("Task database unavailable; using the local fixture.", errorMessage(error));
    return fixturePage(filters);
  }
}

export type TaskDetail = PublicTask;

function normalizeTaskId(id: string): string {
  try {
    return decodeURIComponent(id);
  } catch {
    return id;
  }
}

function getFixtureTaskDetail(id: string): TaskDetail | null {
  const fixture = fixtureTaskById(id);
  if (!fixture) return null;
  const { answer: _answer, source: _source, solutionDraft: _solutionDraft, ...publicTask } = fixture;
  return publicTask;
}

export async function getPublicTaskById(id: string): Promise<TaskDetail | null> {
  const taskId = normalizeTaskId(id);
  if (!process.env.DATABASE_URL) return getFixtureTaskDetail(taskId);
  try {
    const row = await prisma.task.findFirst({
      where: { id: taskId, status: TaskPublicationStatus.PUBLISHED },

      select: {
        id: true,
        catalogNumber: true,
        imageUrl: true,
        statement: true,
        difficulty: true,
        answerFormat: true,
        taskType: { select: { number: true } },
        topicLinks: { select: { topic: { select: { name: true } } } },
        sourceRecords: { select: { source: { select: { key: true } } } },
      },
    });
    if (row) return toPublicTask(row);
  } catch (error) {
    console.warn("Task detail database unavailable; checking the local fixture.", errorMessage(error));
  }

  return getFixtureTaskDetail(taskId);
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
  const taskId = normalizeTaskId(id);
  if (!process.env.DATABASE_URL) return getFixtureTaskForCheck(taskId);
  try {
    const task = await prisma.task.findFirst({
      where: { id: taskId, status: TaskPublicationStatus.PUBLISHED },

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

  return getFixtureTaskForCheck(taskId);
}

function getFixtureHomeStats(): HomeStats {
  return {
    taskCount: fixtureTasks.length,
    topicCount: fixtureTopics().length,
    taskTypeCount: new Set(fixtureTasks.map((task) => task.taskNumber)).size,
    demoTaskCount: fixtureTasks.filter((task) => task.isDemo).length,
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
