import bcrypt from "bcryptjs";
import { Prisma } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const signupSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  email: z.string().trim().email().max(254).transform((value) => value.toLocaleLowerCase("en-US")),
  password: z.string().min(12, "Пароль должен содержать не менее 12 символов.").max(72),
}).strict();

export async function POST(request: NextRequest) {
  const rawBody: unknown = await request.json().catch(() => null);
  const body = signupSchema.safeParse(rawBody);
  if (!body.success) {
    return NextResponse.json({ error: body.error.issues[0]?.message ?? "Проверьте данные регистрации." }, { status: 400 });
  }
  if (Buffer.byteLength(body.data.password, "utf8") > 72) {
    return NextResponse.json({ error: "Пароль слишком длинный для безопасного хеширования; используйте не более 72 байт." }, { status: 400 });
  }
  if (!process.env.DATABASE_URL?.trim()) {
    return NextResponse.json({
      error: "Регистрация недоступна: PostgreSQL не настроен. Локальный каталог и проверка заданий доступны без аккаунта.",
    }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }

  try {
    const existing = await prisma.user.findUnique({ where: { email: body.data.email }, select: { id: true } });
    if (existing) return NextResponse.json({ error: "Аккаунт с таким email уже существует." }, { status: 409 });

    const passwordHash = await bcrypt.hash(body.data.password, 12);
    const user = await prisma.user.create({
      data: {
        name: body.data.name,
        email: body.data.email,
        passwordHash,
      },
      select: { id: true, name: true, email: true, role: true },
    });

    return NextResponse.json({ user }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "Аккаунт с таким email уже существует." }, { status: 409 });
    }
    console.error("POST /api/auth/signup failed:", error);
    return NextResponse.json({ error: "Не удалось создать аккаунт. Проверьте подключение к базе данных." }, { status: 503 });
  }
}
