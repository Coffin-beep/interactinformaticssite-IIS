import bcrypt from "bcryptjs";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { AuthUserAlreadyExistsError, createAuthUser, findAuthUserByEmail } from "@/lib/auth/user-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const signupSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  email: z.string().trim().email().max(254).transform((value) => value.toLocaleLowerCase("en-US")),
  password: z.string().min(8, "Пароль должен содержать не менее 8 символов.").max(72),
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
  try {
    const existing = await findAuthUserByEmail(body.data.email);
    if (existing) return NextResponse.json({ error: "Аккаунт с таким email уже существует." }, { status: 409 });

    const passwordHash = await bcrypt.hash(body.data.password, 12);
    const user = await createAuthUser({
      name: body.data.name ?? null,
      email: body.data.email,
      passwordHash,
    });

    return NextResponse.json({
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
    }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof AuthUserAlreadyExistsError) {
      return NextResponse.json({ error: "Аккаунт с таким email уже существует." }, { status: 409 });
    }
    console.error("POST /api/auth/signup failed:", error);
    return NextResponse.json({ error: "Не удалось сохранить аккаунт. Проверьте доступность хранилища и попробуйте позже." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
