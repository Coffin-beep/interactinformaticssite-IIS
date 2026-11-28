import { UserRole } from "@prisma/client";
import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await getAuthenticatedUser();
    if (!user) return NextResponse.json({ error: "Войдите, чтобы выбирать учеников." }, { status: 401, headers: { "Cache-Control": "no-store, private" } });
    if (user.role !== UserRole.TEACHER && user.role !== UserRole.ADMIN) {
      return NextResponse.json({ error: "Список учеников доступен только учителю." }, { status: 403 });
    }

    const students = await prisma.user.findMany({
      where: { role: UserRole.STUDENT },
      orderBy: [{ name: "asc" }, { email: "asc" }],
      take: 500,
      select: { id: true, name: true, email: true },
    });
    return NextResponse.json({ students }, { headers: { "Cache-Control": "no-store, private" } });
  } catch (error) {
    console.error("GET /api/homework/students failed:", error);
    return NextResponse.json({ error: "Не удалось загрузить список учеников." }, { status: 503, headers: { "Cache-Control": "no-store, private" } });
  }
}
