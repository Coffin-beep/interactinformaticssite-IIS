import { randomUUID } from "node:crypto";
import { AttemptResult, ProgressStatus } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getTaskForCheck } from "@/lib/tasks/service";
import { recordDemoAttempt } from "@/lib/progress/demo-store";
import { normalizeAnswer } from "@/lib/progress/normalization";
import { getVisitorIdentity, setVisitorCookie } from "@/lib/progress/visitor";

export const dynamic = "force-dynamic";

const submissionSchema = z.object({
  answer: z.string().trim().min(1, "Введите ответ перед проверкой.").max(5_000, "Ответ слишком длинный."),
}).strict();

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

  const identity = getVisitorIdentity(request);

  try {
    const task = await getTaskForCheck(id);
    if (!task) return NextResponse.json({ error: "Задание не найдено." }, { status: 404 });
    if (!task.expectedAnswer?.trim()) {
      return NextResponse.json({ error: "Для этого задания пока недоступна автоматическая проверка. Попробуйте свериться с разбором." }, { status: 422 });
    }

    const correct = answersMatch(body.data.answer, task.expectedAnswer);
    const createdAt = new Date();
    if (task.isDatabaseRecord) {
      const userId = identity.userId;
      try {
        await prisma.$transaction(async (tx) => {
          await tx.user.upsert({
            where: { id: userId },
            update: {},
            create: { id: userId, name: "Демо ученик" },
          });
          await tx.attempt.create({
            data: {
              userId,
              taskId: task.id,
              submittedAnswer: body.data.answer,
              result: correct ? AttemptResult.CORRECT : AttemptResult.INCORRECT,
              feedback: correct ? "Ответ принят." : "Ответ не совпал с ожидаемым.",
              createdAt,
            },
          });
          await tx.progress.upsert({
            where: { userId_taskId: { userId, taskId: task.id } },
            update: {
              status: correct ? ProgressStatus.COMPLETED : ProgressStatus.INCORRECT,
              attemptCount: { increment: 1 },
              lastAttemptAt: createdAt,
              completedAt: correct ? createdAt : null,
            },
            create: {
              userId,
              taskId: task.id,
              status: correct ? ProgressStatus.COMPLETED : ProgressStatus.INCORRECT,
              attemptCount: 1,
              lastAttemptAt: createdAt,
              completedAt: correct ? createdAt : null,
            },
          });
        });
      } catch (error) {
        console.error("Could not persist the task attempt:", error);
        return NextResponse.json({ error: "Ответ проверен, но не удалось сохранить попытку. Проверьте подключение к базе и повторите." }, { status: 503 });
      }
    } else {
      recordDemoAttempt(identity.userId, {
        id: randomUUID(),
        taskId: task.id,
        taskNumber: task.taskNumber,
        topic: task.topic,
        userAnswer: body.data.answer,
        correct,
        createdAt: createdAt.toISOString(),
      });
    }

    return setVisitorCookie(NextResponse.json({
      correct,
      message: correct ? "Верно! Отличная работа." : "Пока не совпало. Проверьте вычисления и попробуйте ещё раз.",
    }), identity.cookieValue);
  } catch (error) {
    console.error("POST /api/tasks/[id]/check failed:", error);
    return NextResponse.json({ error: "Не удалось проверить ответ. Попробуйте ещё раз." }, { status: 500 });
  }
}
