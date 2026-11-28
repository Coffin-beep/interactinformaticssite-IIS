import { z } from "zod";

const distinctIds = (ids: string[]) => new Set(ids).size === ids.length;

export const createHomeworkSchema = z.object({
  title: z.string().trim().min(1, "Укажите название домашнего задания.").max(120),
  description: z.string().trim().max(2_000).optional().nullable(),
  deadline: z.coerce.date().refine((value) => Number.isFinite(value.getTime()) && value.getTime() > Date.now(), "Дедлайн должен быть в будущем."),
  taskIds: z.array(z.string().trim().min(1).max(200)).min(1, "Выберите хотя бы одно задание.").max(100).refine(distinctIds, "В списке есть повторяющиеся задания."),
  studentIds: z.array(z.string().trim().min(1).max(200)).max(500).optional().default([]).refine(distinctIds, "В списке есть повторяющиеся ученики."),
}).strict();

export const assignHomeworkSchema = z.object({
  studentIds: z.array(z.string().trim().min(1).max(200)).min(1, "Выберите хотя бы одного ученика.").max(500).refine(distinctIds, "В списке есть повторяющиеся ученики."),
}).strict();

export type CreateHomeworkInput = z.infer<typeof createHomeworkSchema>;
