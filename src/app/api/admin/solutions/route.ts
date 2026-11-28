import { randomBytes, timingSafeEqual } from "node:crypto";
import { UserRole } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { SolutionsFileSchema } from "@/lib/solutions/schema";
import { readSolutionsFile, SolutionsStoreError, writeSolutionsFile } from "@/lib/solutions/store";
import { readMockTaskCatalog } from "@/lib/solutions/catalog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 128 * 1024;

function hasValidSecret(request: NextRequest): boolean {
  const secret = process.env.ADMIN_SECRET;
  const provided = request.headers.get("x-admin-secret");
  if (!secret || Buffer.byteLength(secret, "utf8") < 32 || !provided) return false;

  const expectedDigest = Buffer.from(secret);
  const providedDigest = Buffer.from(provided);
  return expectedDigest.length === providedDigest.length && timingSafeEqual(expectedDigest, providedDigest);
}

async function authorizationError(request: NextRequest): Promise<NextResponse | null> {
  const user = await getAuthenticatedUser();
  if (!user) return NextResponse.json({ error: "Требуется вход администратора." }, { status: 401 });
  if (user.role !== UserRole.ADMIN) return NextResponse.json({ error: "Недостаточно прав." }, { status: 403 });
  if (!hasValidSecret(request)) return NextResponse.json({ error: "Требуется действительный секрет администратора." }, { status: 401 });
  return null;
}

async function validateAgainstCatalog(input: unknown) {
  const parsed = SolutionsFileSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false as const, message: "Данные не соответствуют схеме", issues: parsed.error.issues };
  }

  const tasks = await readMockTaskCatalog();
  const taskNumbers = new Set(tasks.map(({ task_number }) => String(task_number)));
  const fileNumbers = Object.keys(parsed.data).map((key) => key.slice("task_".length)).sort((left, right) => Number(left) - Number(right));
  const catalogNumbers = [...taskNumbers].sort((left, right) => Number(left) - Number(right));

  if (fileNumbers.length !== catalogNumbers.length || fileNumbers.some((number, index) => number !== catalogNumbers[index])) {
    return {
      success: false as const,
      message: "Разборы должны покрывать ровно все mock-задания из tasks.json.",
      expectedTaskNumbers: catalogNumbers,
      receivedTaskNumbers: fileNumbers,
    };
  }

  return { success: true as const, data: parsed.data };
}

export async function GET(request: NextRequest) {
  try {
    const denied = await authorizationError(request);
    if (denied) return denied;

    return NextResponse.json(await readSolutionsFile(), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("GET /api/admin/solutions failed:", error);
    return NextResponse.json({ error: error instanceof SolutionsStoreError ? error.message : "Не удалось загрузить разборы." }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const denied = await authorizationError(request);
    if (denied) return denied;

    const declaredLength = Number(request.headers.get("content-length") ?? 0);
    if (declaredLength > MAX_BODY_BYTES) {
      return NextResponse.json({ error: "Тело запроса слишком большое." }, { status: 413 });
    }

    const bodyText = await request.text();
    if (Buffer.byteLength(bodyText, "utf8") > MAX_BODY_BYTES) {
      return NextResponse.json({ error: "Тело запроса слишком большое." }, { status: 413 });
    }

    let input: unknown;
    try {
      input = JSON.parse(bodyText);
    } catch {
      return NextResponse.json({ error: "Тело запроса должно содержать корректный JSON." }, { status: 400 });
    }

    const validation = await validateAgainstCatalog(input);
    if (!validation.success) {
      return NextResponse.json(validation, { status: 422 });
    }

    const saved = await writeSolutionsFile(validation.data);
    return NextResponse.json({ saved: true, taskCount: Object.keys(saved).length });
  } catch (error) {
    console.error("PUT /api/admin/solutions failed:", error);
    const requestId = randomBytes(6).toString("hex");
    return NextResponse.json({ error: "Не удалось сохранить разборы.", requestId }, { status: 500 });
  }
}
