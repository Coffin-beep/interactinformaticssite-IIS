import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getUserProgress } from "@/lib/progress/service";
import { getVisitorIdentity, setVisitorCookie } from "@/lib/progress/visitor";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const identity = getVisitorIdentity(request);
  try {
    if (process.env.DATABASE_URL) {
      try {
        await prisma.user.upsert({
          where: { id: identity.userId },
          update: {},
          create: { id: identity.userId, name: "Ученик (демо)" },
        });
      } catch {
        // Database-free MVP progress is kept in process memory and is isolated by visitor cookie.
      }
    }

    const progress = await getUserProgress(identity.userId);
    return setVisitorCookie(NextResponse.json(progress, { headers: { "Cache-Control": "no-store, private" } }), identity.cookieValue);
  } catch (error) {
    console.error("GET /api/user/progress failed:", error);
    return setVisitorCookie(
      NextResponse.json({ error: "Не удалось загрузить прогресс." }, { status: 500, headers: { "Cache-Control": "no-store, private" } }),
      identity.cookieValue,
    );
  }
}
