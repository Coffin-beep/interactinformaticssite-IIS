import { NextResponse } from "next/server";
import { getPublicTaskById } from "@/lib/tasks/service";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!id || id.length > 200) {
    return NextResponse.json({ error: "Некорректный идентификатор задания." }, { status: 400 });
  }

  try {
    const task = await getPublicTaskById(id);
    if (!task) return NextResponse.json({ error: "Задание не найдено." }, { status: 404 });
    return NextResponse.json({ task }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("GET /api/tasks/[id] failed:", error);
    return NextResponse.json({ error: "Не удалось загрузить задание." }, { status: 500 });
  }
}
