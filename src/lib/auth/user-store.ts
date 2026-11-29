import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { basename, dirname, resolve } from "node:path";
import { Prisma, type UserRole } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/db";

const roleSchema = z.enum(["STUDENT", "TEACHER", "ADMIN"]);

const storedUserSchema = z.object({
  id: z.string().min(1).max(200),
  name: z.string().max(80).nullable(),
  email: z.string().email().max(254),
  passwordHash: z.string().min(1).max(255),
  role: roleSchema,
  createdAt: z.string().datetime(),
}).strict();

const storedUsersSchema = z.array(storedUserSchema);

type StoredUser = z.infer<typeof storedUserSchema>;

export interface AuthUserRecord {
  id: string;
  name: string | null;
  email: string | null;
  image: string | null;
  role: UserRole;
}

export type AuthUserWithPassword = AuthUserRecord & { passwordHash: string | null };

export interface NewAuthUser {
  name: string | null;
  email: string;
  passwordHash: string;
}

export class AuthUserAlreadyExistsError extends Error {
  constructor() {
    super("An account with this email already exists.");
    this.name = "AuthUserAlreadyExistsError";
  }
}

const databaseConnectionErrorCodes = new Set([
  "ECONNREFUSED",
  "ECONNRESET",
  "ECONNABORTED",
  "ETIMEDOUT",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "EHOSTDOWN",
  "ENOTFOUND",
  "EAI_AGAIN",
  "P1001",
  "P1002",
  "P1017",
]);

let localFallbackDatabaseUrl: string | null = null;

function getDatabaseUrl(): string | null {
  return process.env.DATABASE_URL?.trim() || null;
}

export function isAuthDatabaseConfigured(): boolean {
  const databaseUrl = getDatabaseUrl();
  return Boolean(databaseUrl && databaseUrl !== localFallbackDatabaseUrl);
}

function findDatabaseConnectionErrorCode(error: unknown, seen = new Set<object>()): string | null {
  if (!error || typeof error !== "object" || seen.has(error)) return null;
  seen.add(error);

  const candidate = error as {
    code?: unknown;
    message?: unknown;
    cause?: unknown;
    errors?: unknown;
    originalError?: unknown;
  };
  if (typeof candidate.code === "string" && databaseConnectionErrorCodes.has(candidate.code)) {
    return candidate.code;
  }
  if (typeof candidate.message === "string") {
    const match = candidate.message.match(/\b(?:ECONNREFUSED|ECONNRESET|ECONNABORTED|ETIMEDOUT|EHOSTUNREACH|ENETUNREACH|EHOSTDOWN|ENOTFOUND|EAI_AGAIN|P1001|P1002|P1017)\b/);
    if (match) return match[0];
  }

  const nestedErrors = [
    candidate.cause,
    candidate.originalError,
    ...(Array.isArray(candidate.errors) ? candidate.errors : []),
  ];
  for (const nestedError of nestedErrors) {
    const code = findDatabaseConnectionErrorCode(nestedError, seen);
    if (code) return code;
  }
  return null;
}

async function withAuthStorageFallback<T>(
  databaseOperation: () => Promise<T>,
  localOperation: () => Promise<T>,
): Promise<T> {
  const databaseUrl = getDatabaseUrl();
  if (!databaseUrl || databaseUrl === localFallbackDatabaseUrl) return localOperation();

  try {
    return await databaseOperation();
  } catch (error) {
    const connectionErrorCode = findDatabaseConnectionErrorCode(error);
    if (process.env.NODE_ENV === "production" || !connectionErrorCode) throw error;

    localFallbackDatabaseUrl = databaseUrl;
    console.warn(`Authentication database is unreachable (${connectionErrorCode}); using the local JSON store for this development process.`);
    return localOperation();
  }
}

function normalizeEmail(email: string): string {
  return email.trim().toLocaleLowerCase("en-US");
}

function getLocalUsersFilePath(): string {
  const configuredPath = process.env.AUTH_USERS_FILE?.trim() || ".data/auth-users.json";
  return resolve(/*turbopackIgnore: true*/ process.cwd(), configuredPath);
}

function isNodeErrorWithCode(error: unknown, code: string): error is NodeJS.ErrnoException {
  return error instanceof Error && "code" in error && error.code === code;
}

function parseStoredUsers(json: string): StoredUser[] {
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    throw new Error("The local account store contains invalid JSON.");
  }

  const parsed = storedUsersSchema.safeParse(value);
  if (!parsed.success) throw new Error("The local account store has an invalid structure.");

  const ids = new Set<string>();
  const emails = new Set<string>();
  for (const user of parsed.data) {
    const email = normalizeEmail(user.email);
    if (ids.has(user.id) || emails.has(email)) {
      throw new Error("The local account store contains duplicate users.");
    }
    ids.add(user.id);
    emails.add(email);
  }

  return parsed.data;
}

async function readLocalUsers(): Promise<StoredUser[]> {
  try {
    return parseStoredUsers(await readFile(getLocalUsersFilePath(), "utf8"));
  } catch (error) {
    if (isNodeErrorWithCode(error, "ENOENT")) return [];
    throw error;
  }
}

async function writeLocalUsers(users: StoredUser[]): Promise<void> {
  const filePath = getLocalUsersFilePath();
  const directory = dirname(filePath);
  const tempPath = resolve(directory, `.${basename(filePath)}.${randomUUID()}.tmp`);

  await mkdir(directory, { recursive: true, mode: 0o700 });
  try {
    await writeFile(tempPath, `${JSON.stringify(users, null, 2)}\n`, {
      encoding: "utf8",
      flag: "wx",
      mode: 0o600,
    });
    await rename(tempPath, filePath);
  } catch (error) {
    await unlink(tempPath).catch(() => undefined);
    throw error;
  }
}

let localWriteQueue: Promise<void> = Promise.resolve();

function serializeLocalWrite<T>(operation: () => Promise<T>): Promise<T> {
  const result = localWriteQueue.then(operation);
  localWriteQueue = result.then(() => undefined, () => undefined);
  return result;
}

function toAuthUser(user: StoredUser): AuthUserRecord {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    image: null,
    role: user.role,
  };
}

export async function findAuthUserByEmail(email: string): Promise<AuthUserWithPassword | null> {
  const normalizedEmail = normalizeEmail(email);
  return withAuthStorageFallback(
    () => prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true, name: true, email: true, image: true, role: true, passwordHash: true },
    }),
    async () => {
      const user = (await readLocalUsers()).find((record) => normalizeEmail(record.email) === normalizedEmail);
      return user ? { ...toAuthUser(user), passwordHash: user.passwordHash } : null;
    },
  );
}

export async function findAuthUserById(id: string): Promise<AuthUserRecord | null> {
  return withAuthStorageFallback(
    () => prisma.user.findUnique({
      where: { id },
      select: { id: true, name: true, email: true, image: true, role: true },
    }),
    async () => {
      const user = (await readLocalUsers()).find((record) => record.id === id);
      return user ? toAuthUser(user) : null;
    },
  );
}

export async function createAuthUser(input: NewAuthUser): Promise<AuthUserRecord> {
  const email = normalizeEmail(input.email);
  return withAuthStorageFallback(
    async () => {
      try {
        return await prisma.user.create({
          data: {
            name: input.name,
            email,
            passwordHash: input.passwordHash,
          },
          select: { id: true, name: true, email: true, image: true, role: true },
        });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
          throw new AuthUserAlreadyExistsError();
        }
        throw error;
      }
    },
    () => serializeLocalWrite(async () => {
      const users = await readLocalUsers();
      if (users.some((user) => normalizeEmail(user.email) === email)) {
        throw new AuthUserAlreadyExistsError();
      }

      const user: StoredUser = {
        id: randomUUID(),
        name: input.name,
        email,
        passwordHash: input.passwordHash,
        role: "STUDENT",
        createdAt: new Date().toISOString(),
      };
      await writeLocalUsers([...users, user]);
      return toAuthUser(user);
    }),
  );
}
