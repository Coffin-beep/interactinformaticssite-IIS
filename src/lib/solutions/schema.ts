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

export const DetailedSolutionSchema = z.object({
  taskId: z.string().trim().regex(/^[1-9]\d*$/, "taskId must be a positive task number"),
  analysis: sentenceField(2, 3, "analysis"),
  key_idea: sentenceField(1, 2, "key_idea"),
  step_by_step: z.array(z.string().trim().min(1).max(2_000)).min(3).max(5),
  code_example: z.string().max(12_000).optional().default(""),
  answer_explanation: sentenceField(2, 3, "answer_explanation"),
}).strict();

const EXPECTED_TASK_KEYS = Array.from({ length: 27 }, (_, index) => `task_${index + 1}`);

export const SolutionsFileSchema = z
  .record(z.string().regex(/^task_[1-9]\d*$/), DetailedSolutionSchema)
  .superRefine((solutions, context) => {
    const keys = Object.keys(solutions);
    if (keys.length !== EXPECTED_TASK_KEYS.length || EXPECTED_TASK_KEYS.some((key) => !(key in solutions))) {
      context.addIssue({
        code: "custom",
        message: `The solutions file must contain exactly ${EXPECTED_TASK_KEYS.join(", ")}`,
      });
    }

    for (const [key, solution] of Object.entries(solutions)) {
      if (key !== `task_${solution.taskId}`) {
        context.addIssue({
          code: "custom",
          path: [key, "taskId"],
          message: "The task key must match solution.taskId",
        });
      }
    }
  });

export type DetailedSolution = z.infer<typeof DetailedSolutionSchema>;
export type SolutionsFile = z.infer<typeof SolutionsFileSchema>;
