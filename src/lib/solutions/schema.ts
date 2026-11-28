import { z } from "zod";

function sentenceCount(value: string): number {
  return (value.match(/[.!?…]+(?=\s|$)/g) ?? []).length;
}

function sentenceField(min: number, max: number, label: string) {
  return z.string().trim().min(1).max(4_000).superRefine((value, context) => {
    const count = sentenceCount(value);
    if (count < min || count > max) {
      context.addIssue({
        code: "custom",
        message: `${label} must contain ${min === max ? min : `${min}–${max}`} sentence(s); found ${count}`,
      });
    }
  });
}

const TaskIdSchema = z.string().min(1).max(200).regex(/^[A-Za-z0-9][A-Za-z0-9:_-]*$/);

export const DetailedSolutionSchema = z.object({
  taskId: TaskIdSchema,
  analysis: sentenceField(2, 3, "analysis"),
  key_idea: sentenceField(1, 2, "key_idea"),
  step_by_step: z.array(z.string().trim().min(1).max(2_000)).min(3).max(5),
  code_example: z.string().max(12_000).optional().default(""),
  answer_explanation: sentenceField(2, 3, "answer_explanation"),
}).strict();

export const SolutionsFileSchema = z
  .record(TaskIdSchema, DetailedSolutionSchema)
  .superRefine((solutions, context) => {
    for (const [key, solution] of Object.entries(solutions)) {
      const legacyTaskKey = /^task_([1-9]\d*)$/.exec(key);
      const expectedTaskId = legacyTaskKey?.[1] ?? key;
      if (expectedTaskId !== solution.taskId) {
        context.addIssue({
          code: "custom",
          path: [key, "taskId"],
          message: "The solution key must identify the same task as solution.taskId",
        });
      }
    }
  });

export type DetailedSolution = z.infer<typeof DetailedSolutionSchema>;
export type SolutionsFile = z.infer<typeof SolutionsFileSchema>;
