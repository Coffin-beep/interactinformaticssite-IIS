import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { getUserProgress } from "@/lib/progress/service";

export const dynamic = "force-dynamic";

export async function GET(_request: NextRequest) {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json({ error: "Войдите, чтобы просматривать личный прогресс." }, { status: 401, headers: { "Cache-Control": "no-store, private" } });
    }

    const progress = await getUserProgress(user.id);
    return NextResponse.json(progress, { headers: { "Cache-Control": "no-store, private" } });
  } catch (error) {
    console.error("GET /api/user/progress failed:", error);
    return NextResponse.json({ error: "Не удалось загрузить прогресс. Проверьте подключение к базе данных." }, { status: 503, headers: { "Cache-Control": "no-store, private" } });
  }
}
