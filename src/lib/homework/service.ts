import {
  HomeworkAssignmentStatus,
  HomeworkStatus,
  ProgressStatus,
  TaskPublicationStatus,
  UserRole,
  type Difficulty as PrismaDifficulty,
  type Prisma,
} from "@prisma/client";
import { prisma } from "@/lib/db";
import { defaultHomeworkDeadline } from "@/lib/homework/defaults";
import { EGE_TASK_NUMBERS, MissingEgeTaskNumbersError, selectFullEgeVariant } from "@/lib/homework/variant";
import { toUiDifficulty } from "@/lib/tasks/mapping";
import type { CreateHomeworkInput } from "@/lib/homework/validation";

export { assignHomeworkSchema, createHomeworkSchema } from "@/lib/homework/validation";
export type { CreateHomeworkInput } from "@/lib/homework/validation";

export class HomeworkServiceError extends Error {
  constructor(
    public readonly code: "NOT_FOUND" | "INVALID_TASKS" | "INVALID_STUDENTS" | "DEADLINE_PASSED" | "NOT_COMPLETE",
    message: string,
  ) {
    super(message);
    this.name = "HomeworkServiceError";
  }
}

function homeworkError(code: HomeworkServiceError["code"], message: string): never {
  throw new HomeworkServiceError(code, message);
}

export async function createHomework(input: CreateHomeworkInput, creatorId: string) {
  const deadline = input.deadline ?? defaultHomeworkDeadline();
  if (deadline.getTime() <= Date.now()) {
    homeworkError("DEADLINE_PASSED", "Дедлайн должен быть в будущем.");
  }

  return prisma.$transaction(async (tx) => {
    const taskRowsPromise = input.taskMode === "full_exam"
      ? tx.task.findMany({
          where: {
            status: TaskPublicationStatus.PUBLISHED,
            taskType: { number: { in: EGE_TASK_NUMBERS } },
          },
          select: { id: true, taskType: { select: { number: true } } },
          orderBy: [
            { taskType: { number: "asc" } },
            { catalogNumber: "asc" },
            { id: "asc" },
          ],
        })
      : tx.task.findMany({
          where: { id: { in: input.taskIds }, status: TaskPublicationStatus.PUBLISHED },
          select: { id: true, taskType: { select: { number: true } } },
        });

    const studentsPromise = input.assignToAllStudents
      ? tx.user.findMany({ where: { role: UserRole.STUDENT }, select: { id: true } })
      : input.studentIds.length
        ? tx.user.findMany({ where: { id: { in: input.studentIds }, role: UserRole.STUDENT }, select: { id: true } })
        : Promise.resolve([]);

    const [taskRows, students] = await Promise.all([taskRowsPromise, studentsPromise]);
    let taskIds: string[];
    if (input.taskMode === "full_exam") {
      try {
        taskIds = selectFullEgeVariant(taskRows.map((task) => ({ id: task.id, taskNumber: task.taskType.number })));
      } catch (error) {
        if (error instanceof MissingEgeTaskNumbersError) homeworkError("INVALID_TASKS", error.message);
        throw error;
      }
    } else {
      if (taskRows.length !== input.taskIds.length) {
        homeworkError("INVALID_TASKS", "Одно или несколько заданий не найдены или недоступны для назначения.");
      }
      taskIds = input.taskIds;
    }

    if (!input.assignToAllStudents && students.length !== input.studentIds.length) {
      homeworkError("INVALID_STUDENTS", "Выберите существующих пользователей с ролью ученика.");
    }
    if (input.assignToAllStudents && students.length === 0) {
      homeworkError("INVALID_STUDENTS", "Пока нет зарегистрированных учеников для автоматического назначения.");
    }

    const now = new Date();
    if (deadline.getTime() <= now.getTime()) {
      homeworkError("DEADLINE_PASSED", "Дедлайн должен быть в будущем.");
    }
    const studentIds = students.map(({ id }) => id);
    const homework = await tx.homework.create({
      data: {
        title: input.title,
        description: input.description?.trim() || null,
        deadline,
        createdBy: creatorId,
        status: studentIds.length ? HomeworkStatus.ASSIGNED : HomeworkStatus.DRAFT,
      },
      select: { id: true, title: true, deadline: true, status: true },
    });

    await tx.homeworkTask.createMany({
      data: taskIds.map((taskId, position) => ({ homeworkId: homework.id, taskId, position })),
    });

    if (studentIds.length) {
      await tx.homeworkAssignment.createMany({
        data: studentIds.map((userId) => ({
          homeworkId: homework.id,
          userId,
          status: HomeworkAssignmentStatus.ASSIGNED,
          assignedAt: now,
        })),
      });
      const assignments = await tx.homeworkAssignment.findMany({
        where: { homeworkId: homework.id, userId: { in: studentIds } },
        select: { id: true },
      });
      await tx.homeworkTaskProgress.createMany({
        data: assignments.flatMap(({ id: assignmentId }) => taskIds.map((taskId) => ({
          assignmentId,
          taskId,
          status: ProgressStatus.NOT_STARTED,
        }))),
      });
    }

    return { ...homework, taskCount: taskIds.length, assignmentCount: studentIds.length };
  });
}

export async function listCreatedHomework(userId: string, role: UserRole) {
  const rows = await prisma.homework.findMany({
    where: role === UserRole.ADMIN ? { status: { not: HomeworkStatus.ARCHIVED } } : { createdBy: userId, status: { not: HomeworkStatus.ARCHIVED } },
    orderBy: [{ createdAt: "desc" }],
    select: {
      id: true,
      title: true,
      description: true,
      deadline: true,
      status: true,
      createdAt: true,
      tasks: { select: { taskId: true } },
      assignments: {
        select: {
          id: true,
          status: true,
          taskProgress: { where: { status: ProgressStatus.COMPLETED }, select: { taskId: true } },
        },
      },
    },
  });

  return rows.map((homework) => ({
    id: homework.id,
    title: homework.title,
    description: homework.description,
    deadline: homework.deadline.toISOString(),
    status: homework.status,
    createdAt: homework.createdAt.toISOString(),
    taskCount: homework.tasks.length,
    assignmentCount: homework.assignments.length,
    completedAssignments: homework.assignments.filter((assignment) => assignment.status === HomeworkAssignmentStatus.COMPLETED).length,
  }));
}

export async function listUserHomework(userId: string) {
  const rows = await prisma.homeworkAssignment.findMany({
    where: { userId, homework: { status: { not: HomeworkStatus.ARCHIVED } } },
    orderBy: [{ assignedAt: "desc" }],
    select: {
      id: true,
      status: true,
      completedAt: true,
      assignedAt: true,
      taskProgress: { where: { status: ProgressStatus.COMPLETED }, select: { taskId: true } },
      homework: {
        select: {
          id: true,
          title: true,
          description: true,
          deadline: true,
          tasks: { select: { taskId: true } },
        },
      },
    },
  });

  return rows.map((assignment) => {
    const taskCount = assignment.homework.tasks.length;
    const completedCount = assignment.taskProgress.length;
    return {
      id: assignment.homework.id,
      assignmentId: assignment.id,
      title: assignment.homework.title,
      description: assignment.homework.description,
      deadline: assignment.homework.deadline.toISOString(),
      assignmentStatus: assignment.status,
      completedAt: assignment.completedAt?.toISOString() ?? null,
      assignedAt: assignment.assignedAt?.toISOString() ?? null,
      taskCount,
      completedCount,
      progressPercent: taskCount ? Math.round((completedCount / taskCount) * 100) : 0,
    };
  });
}

function mapHomeworkTask(
  item: {
    position: number;
    taskId: string;
    task: {
      id: string;
      statement: string;
      difficulty: PrismaDifficulty;
      taskType: { number: number };
      topicLinks: Array<{ topic: { name: string } }>;
    };
  },
  progress?: { status: ProgressStatus; attemptCount: number; completedAt: Date | null },
) {
  return {
    id: item.task.id,
    taskNumber: item.task.taskType.number,
    condition: item.task.statement,
    difficulty: toUiDifficulty(item.task.difficulty),
    topic: item.task.topicLinks[0]?.topic.name ?? null,
    position: item.position,
    status: progress?.status ?? ProgressStatus.NOT_STARTED,
    attemptCount: progress?.attemptCount ?? 0,
    completedAt: progress?.completedAt?.toISOString() ?? null,
  };
}

const homeworkTaskSelect = {
  position: true,
  taskId: true,
  task: {
    select: {
      id: true,
      statement: true,
      difficulty: true,
      taskType: { select: { number: true } },
      topicLinks: { select: { topic: { select: { name: true } } } },
    },
  },
} satisfies Prisma.HomeworkTaskSelect;

export async function getHomeworkDetail(homeworkId: string, userId: string, role: UserRole) {
  if (role === UserRole.STUDENT) {
    const assignment = await prisma.homeworkAssignment.findFirst({
      where: {
        homeworkId,
        userId,
        homework: { status: { not: HomeworkStatus.ARCHIVED } },
      },
      select: {
        id: true,
        status: true,
        assignedAt: true,
        completedAt: true,
        taskProgress: { select: { taskId: true, status: true, attemptCount: true, completedAt: true } },
        homework: {
          select: {
            id: true,
            title: true,
            description: true,
            deadline: true,
            createdAt: true,
            tasks: { orderBy: { position: "asc" }, select: homeworkTaskSelect },
          },
        },
      },
    });
    if (!assignment) return null;

    const progressByTask = new Map(assignment.taskProgress.map((progress) => [progress.taskId, progress]));
    const tasks = assignment.homework.tasks.map((item) => mapHomeworkTask(item, progressByTask.get(item.taskId)));
    const completedCount = tasks.filter((task) => task.status === ProgressStatus.COMPLETED).length;
    return {
      id: assignment.homework.id,
      title: assignment.homework.title,
      description: assignment.homework.description,
      deadline: assignment.homework.deadline.toISOString(),
      createdAt: assignment.homework.createdAt.toISOString(),
      taskCount: tasks.length,
      completedCount,
      progressPercent: tasks.length ? Math.round((completedCount / tasks.length) * 100) : 0,
      tasks,
      viewer: {
        type: "student" as const,
        assignmentId: assignment.id,
        status: assignment.status,
        assignedAt: assignment.assignedAt?.toISOString() ?? null,
        completedAt: assignment.completedAt?.toISOString() ?? null,
      },
    };
  }

  const homework = await prisma.homework.findFirst({
    where: {
      id: homeworkId,
      status: { not: HomeworkStatus.ARCHIVED },
      ...(role === UserRole.ADMIN ? {} : { createdBy: userId }),
    },
    select: {
      id: true,
      title: true,
      description: true,
      deadline: true,
      createdAt: true,
      tasks: { orderBy: { position: "asc" }, select: homeworkTaskSelect },
      assignments: {
        orderBy: { assignedAt: "desc" },
        select: {
          id: true,
          userId: true,
          status: true,
          assignedAt: true,
          completedAt: true,
          taskProgress: { where: { status: ProgressStatus.COMPLETED }, select: { taskId: true } },
          student: { select: { id: true, name: true, email: true } },
        },
      },
    },
  });
  if (!homework) return null;

  const tasks = homework.tasks.map((item) => mapHomeworkTask(item));
  return {
    id: homework.id,
    title: homework.title,
    description: homework.description,
    deadline: homework.deadline.toISOString(),
    createdAt: homework.createdAt.toISOString(),
    taskCount: tasks.length,
    completedCount: 0,
    progressPercent: 0,
    tasks,
    viewer: {
      type: "teacher" as const,
      assignments: homework.assignments.map((assignment) => ({
        id: assignment.id,
        userId: assignment.userId,
        studentName: assignment.student.name || assignment.student.email || "Ученик",
        studentEmail: assignment.student.email,
        status: assignment.status,
        assignedAt: assignment.assignedAt?.toISOString() ?? null,
        completedAt: assignment.completedAt?.toISOString() ?? null,
        taskCount: homework.tasks.length,
        completedCount: assignment.taskProgress.length,
      })),
    },
  };
}

export async function assignHomework(homeworkId: string, creatorId: string, role: UserRole, studentIds: string[]) {
  return prisma.$transaction(async (tx) => {
    const homework = await tx.homework.findFirst({
      where: {
        id: homeworkId,
        status: { not: HomeworkStatus.ARCHIVED },
        ...(role === UserRole.ADMIN ? {} : { createdBy: creatorId }),
      },
      select: {
        id: true,
        deadline: true,
        status: true,
        tasks: { select: { taskId: true } },
      },
    });
    if (!homework) homeworkError("NOT_FOUND", "Домашнее задание не найдено.");
    if (homework.status === HomeworkStatus.CLOSED) {
      homeworkError("NOT_FOUND", "Это домашнее задание закрыто.");
    }
    if (homework.deadline.getTime() <= Date.now()) {
      homeworkError("DEADLINE_PASSED", "Нельзя назначить задание с истёкшим дедлайном.");
    }

    const students = await tx.user.findMany({
      where: { id: { in: studentIds }, role: UserRole.STUDENT },
      select: { id: true },
    });
    if (students.length !== studentIds.length) {
      homeworkError("INVALID_STUDENTS", "Выберите существующих пользователей с ролью ученика.");
    }

    const existing = await tx.homeworkAssignment.findMany({
      where: { homeworkId, userId: { in: studentIds } },
      select: { userId: true },
    });
    const existingIds = new Set(existing.map(({ userId }) => userId));
    const newStudentIds = studentIds.filter((id) => !existingIds.has(id));

    if (newStudentIds.length) {
      const assignedAt = new Date();
      await tx.homeworkAssignment.createMany({
        data: newStudentIds.map((userId) => ({
          homeworkId,
          userId,
          status: HomeworkAssignmentStatus.ASSIGNED,
          assignedAt,
        })),
        skipDuplicates: true,
      });
    }

    const assignments = await tx.homeworkAssignment.findMany({
      where: { homeworkId, userId: { in: studentIds } },
      select: { id: true },
    });
    await tx.homeworkTaskProgress.createMany({
      data: assignments.flatMap(({ id: assignmentId }) => homework.tasks.map(({ taskId }) => ({
        assignmentId,
        taskId,
        status: ProgressStatus.NOT_STARTED,
      }))),
      skipDuplicates: true,
    });

    if (homework.status === HomeworkStatus.DRAFT) {
      await tx.homework.update({ where: { id: homeworkId }, data: { status: HomeworkStatus.ASSIGNED } });
    }

    return { homeworkId, addedCount: newStudentIds.length, assignmentCount: assignments.length };
  });
}

export async function completeHomework(homeworkId: string, userId: string) {
  return prisma.$transaction(async (tx) => {
    const assignment = await tx.homeworkAssignment.findFirst({
      where: {
        homeworkId,
        userId,
        homework: { status: { notIn: [HomeworkStatus.CLOSED, HomeworkStatus.ARCHIVED] } },
      },
      select: {
        id: true,
        status: true,
        completedAt: true,
        homework: { select: { deadline: true, tasks: { select: { taskId: true } } } },
        taskProgress: { where: { status: ProgressStatus.COMPLETED }, select: { taskId: true } },
      },
    });
    if (!assignment) homeworkError("NOT_FOUND", "Домашнее задание не найдено.");

    if (assignment.status === HomeworkAssignmentStatus.COMPLETED) {
      return {
        status: assignment.status,
        completedAt: assignment.completedAt?.toISOString() ?? null,
        late: Boolean(assignment.completedAt && assignment.completedAt > assignment.homework.deadline),
      };
    }

    const requiredTaskIds = new Set(assignment.homework.tasks.map(({ taskId }) => taskId));
    const completedTaskIds = new Set(assignment.taskProgress.map(({ taskId }) => taskId));
    if (requiredTaskIds.size === 0 || [...requiredTaskIds].some((taskId) => !completedTaskIds.has(taskId))) {
      homeworkError("NOT_COMPLETE", "Сначала решите все задания домашней работы.");
    }

    const completedAt = new Date();
    const updated = await tx.homeworkAssignment.update({
      where: { id: assignment.id },
      data: { status: HomeworkAssignmentStatus.COMPLETED, completedAt },
      select: { status: true, completedAt: true, homework: { select: { deadline: true } } },
    });
    return {
      status: updated.status,
      completedAt: updated.completedAt?.toISOString() ?? null,
      late: Boolean(updated.completedAt && updated.completedAt > updated.homework.deadline),
    };
  });
}
