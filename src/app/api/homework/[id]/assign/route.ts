import { UserRole } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import {
  assignHomework,
  assignHomeworkSchema,
  HomeworkServiceError,
} from "@/lib/homework/service";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!id || id.length > 200) return NextResponse.json({ error: "Некорректный идентификатор домашнего задания." }, { status: 400 });

  try {
    const user = await getAuthenticatedUser();
    if (!user) return NextResponse.json({ error: "Войдите, чтобы назначить домашнее задание." }, { status: 401, headers: { "Cache-Control": "no-store, private" } });
    if (user.role !== UserRole.TEACHER && user.role !== UserRole.ADMIN) {
      return NextResponse.json({ error: "Назначать задания могут только учителя." }, { status: 403 });
    }

    const rawBody: unknown = await request.json().catch(() => null);
    const parsed = assignHomeworkSchema.safeParse(rawBody);
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Выберите учеников." }, { status: 400 });

    const result = await assignHomework(id, user.id, user.role, parsed.data.studentIds);
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store, private" } });
  } catch (error) {
    if (error instanceof HomeworkServiceError) {
      const status = error.code === "NOT_FOUND" ? 404 : error.code === "DEADLINE_PASSED" ? 409 : 422;
      return NextResponse.json({ error: error.message }, { status });
    }
    console.error("POST /api/homework/[id]/assign failed:", error);
    return NextResponse.json({ error: "Не удалось назначить домашнее задание." }, { status: 503, headers: { "Cache-Control": "no-store, private" } });
  }
}
