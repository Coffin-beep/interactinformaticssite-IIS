import { UserRole } from "@prisma/client";
import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { completeHomework, HomeworkServiceError } from "@/lib/homework/service";

export const dynamic = "force-dynamic";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!id || id.length > 200) return NextResponse.json({ error: "Некорректный идентификатор домашнего задания." }, { status: 400 });

  try {
    const user = await getAuthenticatedUser();
    if (!user) return NextResponse.json({ error: "Войдите, чтобы завершить домашнее задание." }, { status: 401, headers: { "Cache-Control": "no-store, private" } });
    if (user.role !== UserRole.STUDENT) return NextResponse.json({ error: "Завершать назначение может только ученик." }, { status: 403 });

    const result = await completeHomework(id, user.id);
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store, private" } });
  } catch (error) {
    if (error instanceof HomeworkServiceError) {
      return NextResponse.json({ error: error.message }, { status: error.code === "NOT_FOUND" ? 404 : 409 });
    }
    console.error("POST /api/homework/[id]/complete failed:", error);
    return NextResponse.json({ error: "Не удалось завершить домашнее задание." }, { status: 503, headers: { "Cache-Control": "no-store, private" } });
  }
}
