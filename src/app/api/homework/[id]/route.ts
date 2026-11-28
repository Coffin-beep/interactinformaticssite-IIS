import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { getHomeworkDetail } from "@/lib/homework/service";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!id || id.length > 200) return NextResponse.json({ error: "Некорректный идентификатор домашнего задания." }, { status: 400 });

  try {
    const user = await getAuthenticatedUser();
    if (!user) return NextResponse.json({ error: "Войдите, чтобы просматривать домашнее задание." }, { status: 401, headers: { "Cache-Control": "no-store, private" } });

    const homework = await getHomeworkDetail(id, user.id, user.role);
    if (!homework) return NextResponse.json({ error: "Домашнее задание не найдено." }, { status: 404, headers: { "Cache-Control": "no-store, private" } });
    return NextResponse.json({ homework }, { headers: { "Cache-Control": "no-store, private" } });
  } catch (error) {
    console.error("GET /api/homework/[id] failed:", error);
    return NextResponse.json({ error: "Не удалось загрузить домашнее задание." }, { status: 503, headers: { "Cache-Control": "no-store, private" } });
  }
}
