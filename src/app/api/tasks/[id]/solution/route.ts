import { NextResponse } from "next/server";
import { getPublicTaskById } from "@/lib/tasks/service";
import { readSolutionsFile, SolutionsStoreError } from "@/lib/solutions/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const noStoreHeaders = { "Cache-Control": "no-store" };
const missingMessage = "Разбор для этого задания пока не добавлен";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!id || id.length > 200) {
    return NextResponse.json({ found: false, message: "Некорректный идентификатор задания." }, { status: 400, headers: noStoreHeaders });
  }

  try {
    const task = await getPublicTaskById(id);
    const taskNumber = task?.taskNumber;
    if (!taskNumber) {
      return NextResponse.json({ found: false, message: missingMessage }, { status: 404, headers: noStoreHeaders });
    }

    const solutions = await readSolutionsFile();
    const solution = solutions[`task_${taskNumber}`];
    if (!solution) {
      return NextResponse.json({ found: false, message: missingMessage }, { status: 404, headers: noStoreHeaders });
    }

    return NextResponse.json({ found: true, solution }, { headers: noStoreHeaders });
  } catch (error) {
    console.error("GET /api/tasks/[id]/solution failed:", error);
    const message = error instanceof SolutionsStoreError
      ? error.message
      : "Ошибка загрузки разбора. Попробуйте позже.";
    return NextResponse.json({ found: false, message }, { status: 500, headers: noStoreHeaders });
  }
}
