import bcrypt from "bcryptjs";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { AuthUserAlreadyExistsError, createAuthUser, findAuthUserByEmail } from "@/lib/auth/user-store";
import { BCRYPT_MAX_PASSWORD_BYTES, isWithinBcryptPasswordLimit, PASSWORD_MIN_CHARACTERS } from "@/lib/auth/password-policy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const noStoreHeaders = { "Cache-Control": "no-store" };

const signupSchema = z.object({
  name: z.string().trim().min(1, "Имя не может быть пустым.").max(80, "Имя не должно быть длиннее 80 символов.").optional(),
  email: z.string()
    .trim()
    .email("Введите корректный email-адрес.")
    .max(254, "Email не должен быть длиннее 254 символов.")
    .transform((value) => value.toLocaleLowerCase("en-US")),
  password: z.string()
    .max(BCRYPT_MAX_PASSWORD_BYTES, `Пароль не должен содержать более ${BCRYPT_MAX_PASSWORD_BYTES} символов.`)
    .superRefine((value, context) => {
      if (Array.from(value).length < PASSWORD_MIN_CHARACTERS) {
        context.addIssue({
          code: "custom",
          message: `Пароль должен содержать не менее ${PASSWORD_MIN_CHARACTERS} символов.`,
        });
      }
    }),
}).strict();

export async function POST(request: NextRequest) {
  const rawBody: unknown = await request.json().catch(() => null);
  const body = signupSchema.safeParse(rawBody);
  if (!body.success) {
    const issue = body.error.issues[0];
    const field = issue?.path[0];
    const message = issue?.code === "unrecognized_keys"
      ? "Запрос содержит неподдерживаемые поля."
      : issue?.code === "invalid_type"
        ? field === "email"
          ? "Введите email-адрес."
          : field === "password"
            ? "Введите пароль."
            : "Передайте данные регистрации в формате JSON."
        : issue?.message ?? "Проверьте данные регистрации.";
    return NextResponse.json({ error: message }, { status: 400, headers: noStoreHeaders });
  }
  if (!isWithinBcryptPasswordLimit(body.data.password)) {
    return NextResponse.json({ error: `Пароль слишком длинный для bcrypt: используйте не более ${BCRYPT_MAX_PASSWORD_BYTES} байт в UTF-8.` }, { status: 400, headers: noStoreHeaders });
  }
  try {
    const existing = await findAuthUserByEmail(body.data.email);
    if (existing) return NextResponse.json({ error: "Аккаунт с таким email уже существует." }, { status: 409, headers: noStoreHeaders });

    const passwordHash = await bcrypt.hash(body.data.password, 12);
    const user = await createAuthUser({
      name: body.data.name ?? null,
      email: body.data.email,
      passwordHash,
    });

    return NextResponse.json({
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
    }, { status: 201, headers: noStoreHeaders });
  } catch (error) {
    if (error instanceof AuthUserAlreadyExistsError) {
      return NextResponse.json({ error: "Аккаунт с таким email уже существует." }, { status: 409, headers: noStoreHeaders });
    }
    console.error("POST /api/auth/signup failed:", error);
    return NextResponse.json({ error: "Не удалось сохранить аккаунт. Проверьте доступность хранилища и попробуйте позже." }, { status: 503, headers: noStoreHeaders });
  }
}
