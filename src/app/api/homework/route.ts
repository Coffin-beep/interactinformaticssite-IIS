import { UserRole } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import {
  createHomework,
  createHomeworkSchema,
  HomeworkServiceError,
  listCreatedHomework,
} from "@/lib/homework/service";

export const dynamic = "force-dynamic";

function isStaff(role: UserRole): boolean {
  return role === UserRole.TEACHER || role === UserRole.ADMIN;
}

export async function GET() {
  try {
    const user = await getAuthenticatedUser();
    if (!user) return NextResponse.json({ error: "Войдите, чтобы просматривать домашние задания." }, { status: 401, headers: { "Cache-Control": "no-store, private" } });
    if (!isStaff(user.role)) return NextResponse.json({ error: "Создавать домашние задания могут только учителя." }, { status: 403 });

    const homeworks = await listCreatedHomework(user.id, user.role);
    return NextResponse.json({ homeworks }, { headers: { "Cache-Control": "no-store, private" } });
  } catch (error) {
    console.error("GET /api/homework failed:", error);
    return NextResponse.json({ error: "Не удалось загрузить домашние задания." }, { status: 503, headers: { "Cache-Control": "no-store, private" } });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getAuthenticatedUser();
    if (!user) return NextResponse.json({ error: "Войдите, чтобы создать домашнее задание." }, { status: 401, headers: { "Cache-Control": "no-store, private" } });
    if (!isStaff(user.role)) return NextResponse.json({ error: "Создавать домашние задания могут только учителя." }, { status: 403 });

    const rawBody: unknown = await request.json().catch(() => null);
    const parsed = createHomeworkSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Проверьте данные домашнего задания." }, { status: 400 });
    }
    if (parsed.data.deadline && parsed.data.deadline.getTime() <= Date.now()) {
      return NextResponse.json({ error: "Дедлайн должен быть в будущем." }, { status: 400 });
    }

    const homework = await createHomework(parsed.data, user.id);
    return NextResponse.json({ homework }, { status: 201, headers: { "Cache-Control": "no-store, private" } });
  } catch (error) {
    if (error instanceof HomeworkServiceError) {
      const status = error.code === "DEADLINE_PASSED" ? 400 : error.code === "INVALID_TASKS" || error.code === "INVALID_STUDENTS" ? 422 : 400;
      return NextResponse.json({ error: error.message }, { status });
    }
    console.error("POST /api/homework failed:", error);
    return NextResponse.json({ error: "Не удалось создать домашнее задание. Проверьте подключение к базе данных." }, { status: 503, headers: { "Cache-Control": "no-store, private" } });
  }
}
