import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { listTasks, parseDifficulty } from "@/lib/tasks/service";

const taskNumberSchema = z.coerce.number().int().min(1).max(27).optional();
const catalogNumberSchema = z.coerce.number().int().min(1).max(2_147_483_647).optional();
const pageSchema = z.coerce.number().int().min(1).max(100_000).default(1);
const limitSchema = z.coerce.number().int().min(1).max(50).default(12);

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const rawNumber = params.get("taskNumber");
  const rawCatalogNumber = params.get("catalogNumber");
  const rawPage = params.get("page") ?? "1";
  const rawLimit = params.get("limit") ?? "12";

  const taskNumberResult = taskNumberSchema.safeParse(rawNumber === null || rawNumber === "" ? undefined : rawNumber);
  const catalogNumberResult = catalogNumberSchema.safeParse(
    rawCatalogNumber === null || rawCatalogNumber === "" ? undefined : rawCatalogNumber,
  );
  const pageResult = pageSchema.safeParse(rawPage);
  const limitResult = limitSchema.safeParse(rawLimit);
  if (!taskNumberResult.success || !catalogNumberResult.success || !pageResult.success || !limitResult.success) {
    return NextResponse.json({ error: "Некорректные параметры фильтра или пагинации." }, { status: 400 });
  }

  const rawDifficulty = params.get("difficulty");
  if (rawDifficulty && !parseDifficulty(rawDifficulty)) {
    return NextResponse.json({ error: "difficulty должен быть easy, medium или hard." }, { status: 400 });
  }

  const topic = params.get("topic")?.trim();
  if (topic && topic.length > 120) {
    return NextResponse.json({ error: "Название темы слишком длинное." }, { status: 400 });
  }

  try {
    const result = await listTasks({
      taskNumber: taskNumberResult.data,
      catalogNumber: catalogNumberResult.data,
      topic: topic || undefined,
      difficulty: parseDifficulty(rawDifficulty),
      page: pageResult.data,
      limit: limitResult.data,
    });
    return NextResponse.json(result, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("GET /api/tasks failed:", error);
    return NextResponse.json({ error: "Не удалось загрузить задания. Попробуйте ещё раз." }, { status: 500 });
  }
}
