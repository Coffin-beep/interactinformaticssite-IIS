import { ProgressStatus, TaskPublicationStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { fixtureTasks, fixtureTopics } from "@/lib/tasks/fixture";
import { getDemoAttempts } from "@/lib/progress/demo-store";

export interface ProgressAttemptView {
  id: string;
  taskId: string;
  taskNumber: number;
  topic: string | null;
  correct: boolean;
  createdAt: string;
}

export interface TopicProgressView {
  topic: string;
  completed: number;
  total: number;
  percent: number;
}

export interface UserProgressView {
  demoMode: boolean;
  storageMode: "database" | "memory";
  totalTasks: number;
  completedTasks: number;
  attemptCount: number;
  accuracy: number;
  streakDays: number;
  topicProgress: TopicProgressView[];
  recentAttempts: ProgressAttemptView[];
}

function currentStreak(dates: string[]): number {
  if (dates.length === 0) return 0;
  const day = (value: Date) => new Date(Date.UTC(value.getFullYear(), value.getMonth(), value.getDate())).getTime();
  const attempted = new Set(dates.map((date) => day(new Date(date))));
  const today = day(new Date());
  let cursor = attempted.has(today) ? today : today - 86_400_000;
  if (!attempted.has(cursor)) return 0;
  let streak = 0;
  while (attempted.has(cursor)) {
    streak += 1;
    cursor -= 86_400_000;
  }
  return streak;
}

function fromDemoAttempts(userId: string): UserProgressView {
  const attempts = getDemoAttempts(userId);
  const completedIds = new Set(attempts.filter((item) => item.correct).map((item) => item.taskId));
  const topics = fixtureTopics();
  const topicProgress = topics
    .map((topic) => {
      const topicTasks = fixtureTasks.filter((task) => task.topics.includes(topic));
      const completed = topicTasks.filter((task) => completedIds.has(task.id)).length;
      return {
        topic,
        completed,
        total: topicTasks.length,
        percent: topicTasks.length ? Math.round((completed / topicTasks.length) * 100) : 0,
      };
    })
    .sort((a, b) => b.percent - a.percent || a.topic.localeCompare(b.topic, "ru"));
  const correctCount = attempts.filter((item) => item.correct).length;
  return {
    demoMode: true,
    storageMode: "memory",
    totalTasks: fixtureTasks.length,
    completedTasks: completedIds.size,
    attemptCount: attempts.length,
    accuracy: attempts.length ? Math.round((correctCount / attempts.length) * 100) : 0,
    streakDays: currentStreak(attempts.map((item) => item.createdAt)),
    topicProgress,
    recentAttempts: attempts.slice(0, 8).map((item) => ({
      id: item.id,
      taskId: item.taskId,
      taskNumber: item.taskNumber,
      topic: item.topic,
      correct: item.correct,
      createdAt: item.createdAt,
    })),
  };
}

export async function getUserProgress(userId: string): Promise<UserProgressView> {
  if (!process.env.DATABASE_URL) return fromDemoAttempts(userId);
  try {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
    if (!user) return fromDemoAttempts(userId);

    const [totalTasks, completedTasks, attemptCount, correctAttemptCount, attempts, topicRows] = await Promise.all([
      prisma.task.count({ where: { status: TaskPublicationStatus.PUBLISHED } }),
      prisma.progress.count({ where: { userId, status: ProgressStatus.COMPLETED, task: { status: TaskPublicationStatus.PUBLISHED } } }),
      prisma.attempt.count({ where: { userId } }),
      prisma.attempt.count({ where: { userId, result: "CORRECT" } }),
      prisma.attempt.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        take: 100,
        select: {
          id: true,
          taskId: true,
          result: true,
          createdAt: true,
          task: {
            select: {
              taskType: { select: { number: true } },
              topicLinks: { select: { topic: { select: { name: true } } } },
            },
          },
        },
      }),
      prisma.topic.findMany({
        where: { taskLinks: { some: { task: { status: TaskPublicationStatus.PUBLISHED } } } },
        orderBy: { name: "asc" },
        select: {
          name: true,
          taskLinks: {
            where: { task: { status: TaskPublicationStatus.PUBLISHED } },
            select: {
              task: {
                select: {
                  progress: { where: { userId }, select: { status: true } },
                },
              },
            },
          },
        },
      }),
    ]);

    const mappedAttempts = attempts.map((item) => ({
      id: item.id,
      taskId: item.taskId,
      taskNumber: item.task.taskType.number,
      topic: item.task.topicLinks[0]?.topic.name ?? null,
      correct: item.result === "CORRECT",
      createdAt: item.createdAt.toISOString(),
    }));
    const topicProgress = topicRows
      .map((row) => {
        const total = row.taskLinks.length;
        const completed = row.taskLinks.filter((link) => link.task.progress[0]?.status === ProgressStatus.COMPLETED).length;
        return { topic: row.name, total, completed, percent: total ? Math.round((completed / total) * 100) : 0 };
      })
      .sort((a, b) => b.percent - a.percent || a.topic.localeCompare(b.topic, "ru"));

    return {
      demoMode: userId.startsWith("guest-"),
      storageMode: "database",
      totalTasks,
      completedTasks,
      attemptCount,
      accuracy: attemptCount ? Math.round((correctAttemptCount / attemptCount) * 100) : 0,
      streakDays: currentStreak(attempts.map((item) => item.createdAt.toISOString())),
      topicProgress,
      recentAttempts: mappedAttempts.slice(0, 8),
    };
  } catch (error) {
    console.warn("Progress database unavailable; using the MVP demo dashboard.", error instanceof Error ? error.message : error);
    return fromDemoAttempts(userId);
  }
}
