import { z } from "zod";

const distinctIds = (ids: string[]) => new Set(ids).size === ids.length;

export const homeworkTaskModeSchema = z.enum(["custom", "full_exam"]);
export type HomeworkTaskMode = z.infer<typeof homeworkTaskModeSchema>;

export const createHomeworkSchema = z.object({
  title: z.string().trim().min(1, "Укажите название домашнего задания.").max(120),
  description: z.string().trim().max(2_000).optional().nullable(),
  deadline: z.coerce.date().optional().refine(
    (value) => value === undefined || (Number.isFinite(value.getTime()) && value.getTime() > Date.now()),
    "Дедлайн должен быть в будущем.",
  ),
  taskMode: homeworkTaskModeSchema.default("custom"),
  taskIds: z.array(z.string().trim().min(1).max(200)).max(100).optional().default([]).refine(distinctIds, "В списке есть повторяющиеся задания."),
  assignToAllStudents: z.boolean().optional().default(true),
  studentIds: z.array(z.string().trim().min(1).max(200)).max(500).optional().default([]).refine(distinctIds, "В списке есть повторяющиеся ученики."),
}).strict().superRefine((data, context) => {
  if (data.taskMode === "custom" && data.taskIds.length === 0) {
    context.addIssue({
      code: "custom",
      path: ["taskIds"],
      message: "Выберите хотя бы одно задание.",
    });
  }
  if (data.taskMode === "full_exam" && data.taskIds.length > 0) {
    context.addIssue({
      code: "custom",
      path: ["taskIds"],
      message: "Для полного варианта задания подбираются автоматически.",
    });
  }
  if (data.assignToAllStudents && data.studentIds.length > 0) {
    context.addIssue({
      code: "custom",
      path: ["studentIds"],
      message: "Укажите либо автоматическое назначение всем ученикам, либо конкретный список учеников.",
    });
  }
});

export const assignHomeworkSchema = z.object({
  studentIds: z.array(z.string().trim().min(1).max(200)).min(1, "Выберите хотя бы одного ученика.").max(500).refine(distinctIds, "В списке есть повторяющиеся ученики."),
}).strict();

export type CreateHomeworkInput = z.infer<typeof createHomeworkSchema>;
