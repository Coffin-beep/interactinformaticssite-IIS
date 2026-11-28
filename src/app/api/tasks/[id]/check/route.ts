import { randomUUID } from "node:crypto";
import { AttemptResult, HomeworkAssignmentStatus, HomeworkStatus, ProgressStatus } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getTaskForCheck } from "@/lib/tasks/service";
import { recordDemoAttempt } from "@/lib/progress/demo-store";
import { normalizeAnswer } from "@/lib/progress/normalization";

export const dynamic = "force-dynamic";

const submissionSchema = z.object({
  answer: z.string().trim().min(1, "Введите ответ перед проверкой.").max(5_000, "Ответ слишком длинный."),
  homeworkAssignmentId: z.string().trim().min(1).max(200).optional(),
}).strict();

class HomeworkContextError extends Error {}

function answersMatch(submitted: string, expected: string): boolean {
  const left = normalizeAnswer(submitted).replace(/[−–—]/g, "-").replace(/,/g, ".");
  const right = normalizeAnswer(expected).replace(/[−–—]/g, "-").replace(/,/g, ".");
  if (left === right) return true;
  const leftNumber = Number(left);
  const rightNumber = Number(right);
  return Number.isFinite(leftNumber) && Number.isFinite(rightNumber) && Math.abs(leftNumber - rightNumber) < 1e-10;
}

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!id || id.length > 200) {
    return NextResponse.json({ error: "Некорректный идентификатор задания." }, { status: 400 });
  }

  const rawBody: unknown = await request.json().catch(() => null);
  const body = submissionSchema.safeParse(rawBody);
  if (!body.success) {
    const issue = body.error.issues[0];
    const message = issue?.code === "invalid_type"
      ? "Введите ответ в текстовом формате."
      : issue?.code === "unrecognized_keys"
        ? "Запрос содержит недопустимые поля."
        : issue?.message ?? "Проверьте введённый ответ.";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  try {
    const user = await getAuthenticatedUser();
    if (body.data.homeworkAssignmentId && !user) {
      return NextResponse.json({ error: "Войдите, чтобы сохранить результат в домашнем задании." }, { status: 401, headers: { "Cache-Control": "no-store, private" } });
    }

    const task = await getTaskForCheck(id);
    if (!task) return NextResponse.json({ error: "Задание не найдено." }, { status: 404 });
    if (!task.expectedAnswer?.trim()) {
      return NextResponse.json({ error: "Для этого задания пока недоступна автоматическая проверка. Попробуйте свериться с разбором." }, { status: 422 });
    }

    if (body.data.homeworkAssignmentId && !task.isDatabaseRecord) {
      return NextResponse.json({ error: "Это демо-задание нельзя связать с назначением." }, { status: 404 });
    }

    const correct = answersMatch(body.data.answer, task.expectedAnswer);
    const createdAt = new Date();
    let progressSaved = false;

    if (task.isDatabaseRecord && user) {
      try {
        await prisma.$transaction(async (tx) => {
          let assignment: { id: string; status: HomeworkAssignmentStatus } | null = null;
          if (body.data.homeworkAssignmentId) {
            assignment = await tx.homeworkAssignment.findFirst({
              where: {
                id: body.data.homeworkAssignmentId,
                userId: user.id,
                homework: {
                  status: { notIn: [HomeworkStatus.CLOSED, HomeworkStatus.ARCHIVED] },
                  tasks: { some: { taskId: task.id } },
                },
              },
              select: { id: true, status: true },
            });
            if (!assignment) throw new HomeworkContextError("Домашнее задание не найдено или это задание в него не входит.");
          }

          await tx.attempt.create({
            data: {
              userId: user.id,
              taskId: task.id,
              homeworkAssignmentId: assignment?.id,
              submittedAnswer: body.data.answer,
              result: correct ? AttemptResult.CORRECT : AttemptResult.INCORRECT,
              feedback: correct ? "Ответ принят." : "Ответ не совпал с ожидаемым.",
              createdAt,
            },
          });
          const userProgressKey = { userId_taskId: { userId: user.id, taskId: task.id } };
          const priorUserProgress = await tx.progress.findUnique({ where: userProgressKey, select: { status: true, completedAt: true } });
          const remainsCompleted = priorUserProgress?.status === ProgressStatus.COMPLETED;
          await tx.progress.upsert({
            where: userProgressKey,
            update: {
              status: remainsCompleted || correct ? ProgressStatus.COMPLETED : ProgressStatus.INCORRECT,
              attemptCount: { increment: 1 },
              lastAttemptAt: createdAt,
              completedAt: remainsCompleted ? priorUserProgress?.completedAt : correct ? createdAt : null,
            },
            create: {
              userId: user.id,
              taskId: task.id,
              status: correct ? ProgressStatus.COMPLETED : ProgressStatus.INCORRECT,
              attemptCount: 1,
              lastAttemptAt: createdAt,
              completedAt: correct ? createdAt : null,
            },
          });

          if (assignment) {
            const progressKey = { assignmentId_taskId: { assignmentId: assignment.id, taskId: task.id } };
            const previousProgress = await tx.homeworkTaskProgress.findUnique({ where: progressKey, select: { status: true } });
            if (previousProgress) {
              await tx.homeworkTaskProgress.update({
                where: progressKey,
                data: {
                  status: previousProgress.status === ProgressStatus.COMPLETED ? ProgressStatus.COMPLETED : correct ? ProgressStatus.COMPLETED : ProgressStatus.INCORRECT,
                  attemptCount: { increment: 1 },
                  lastAttemptAt: createdAt,
                  ...(correct && previousProgress.status !== ProgressStatus.COMPLETED ? { completedAt: createdAt } : {}),
                },
              });
            } else {
              await tx.homeworkTaskProgress.create({
                data: {
                  assignmentId: assignment.id,
                  taskId: task.id,
                  status: correct ? ProgressStatus.COMPLETED : ProgressStatus.INCORRECT,
                  attemptCount: 1,
                  lastAttemptAt: createdAt,
                  completedAt: correct ? createdAt : null,
                },
              });
            }

            if (assignment.status !== HomeworkAssignmentStatus.COMPLETED) {
              const [requiredCount, completedCount] = await Promise.all([
                tx.homeworkTask.count({ where: { homework: { assignments: { some: { id: assignment.id } } } } }),
                tx.homeworkTaskProgress.count({ where: { assignmentId: assignment.id, status: ProgressStatus.COMPLETED } }),
              ]);
              const completedAll = requiredCount > 0 && completedCount >= requiredCount;
              await tx.homeworkAssignment.update({
                where: { id: assignment.id },
                data: completedAll
                  ? { status: HomeworkAssignmentStatus.COMPLETED, completedAt: createdAt }
                  : { status: HomeworkAssignmentStatus.IN_PROGRESS },
              });
            }
          }
        });
        progressSaved = true;
      } catch (error) {
        if (error instanceof HomeworkContextError) {
          return NextResponse.json({ error: error.message }, { status: 404, headers: { "Cache-Control": "no-store, private" } });
        }
        console.error("Could not persist the task attempt:", error);
        return NextResponse.json({ error: "Ответ проверен, но не удалось сохранить попытку. Проверьте подключение к базе и повторите." }, { status: 503, headers: { "Cache-Control": "no-store, private" } });
      }
    } else if (!task.isDatabaseRecord && user) {
      recordDemoAttempt(user.id, {
        id: randomUUID(),
        taskId: task.id,
        taskNumber: task.taskNumber,
        topic: task.topic,
        userAnswer: body.data.answer,
        correct,
        createdAt: createdAt.toISOString(),
      });
      progressSaved = true;
    }

    return NextResponse.json({
      correct,
      progressSaved,
      message: correct ? "Верно! Отличная работа." : "Пока не совпало. Проверьте вычисления и попробуйте ещё раз.",
    }, { headers: { "Cache-Control": "no-store, private" } });
  } catch (error) {
    console.error("POST /api/tasks/[id]/check failed:", error);
    return NextResponse.json({ error: "Не удалось проверить ответ. Попробуйте ещё раз." }, { status: 500, headers: { "Cache-Control": "no-store, private" } });
  }
}
