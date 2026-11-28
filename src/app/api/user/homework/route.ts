import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { listUserHomework } from "@/lib/homework/service";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await getAuthenticatedUser();
    if (!user) return NextResponse.json({ error: "Войдите, чтобы просматривать свои домашние задания." }, { status: 401, headers: { "Cache-Control": "no-store, private" } });

    const homeworks = await listUserHomework(user.id);
    return NextResponse.json({ homeworks }, { headers: { "Cache-Control": "no-store, private" } });
  } catch (error) {
    console.error("GET /api/user/homework failed:", error);
    return NextResponse.json({ error: "Не удалось загрузить домашние задания." }, { status: 503, headers: { "Cache-Control": "no-store, private" } });
  }
}
