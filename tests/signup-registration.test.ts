import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { NextRequest } from "next/server";
import { POST } from "@/app/api/auth/signup/route";
import { authorizeCredentials } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isAuthDatabaseConfigured } from "@/lib/auth/user-store";

test("signup persists a bcrypt account without PostgreSQL and credentials can authenticate it", async () => {
  const previousDatabaseUrl = process.env.DATABASE_URL;
  const previousUsersFile = process.env.AUTH_USERS_FILE;
  const temporaryDirectory = await mkdtemp(join(tmpdir(), "ege-auth-test-"));
  const usersFile = join(temporaryDirectory, "users.json");
  delete process.env.DATABASE_URL;
  process.env.AUTH_USERS_FILE = usersFile;

  try {
    const validPassword = "abc12345";
    const signup = (email: string, password = validPassword) => POST(new NextRequest("http://localhost/api/auth/signup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    }));

    const invalidEmailResponse = await signup("not-an-email");
    assert.equal(invalidEmailResponse.status, 400);
    const invalidEmailPayload = await invalidEmailResponse.json() as { error?: string };
    assert.match(invalidEmailPayload.error ?? "", /корректный email/);

    const tooShortResponse = await signup("too-short@example.test", "1234567");
    assert.equal(tooShortResponse.status, 400);
    const tooShortPayload = await tooShortResponse.json() as { error?: string };
    assert.match(tooShortPayload.error ?? "", /не менее 8 символов/);

    const tooFewUnicodeCharacters = await signup("unicode-short@example.test", "😀".repeat(4));
    assert.equal(tooFewUnicodeCharacters.status, 400);
    const tooFewUnicodePayload = await tooFewUnicodeCharacters.json() as { error?: string };
    assert.match(tooFewUnicodePayload.error ?? "", /не менее 8 символов/);

    const tooLongUtf8Response = await signup("too-long@example.test", "я".repeat(37));
    assert.equal(tooLongUtf8Response.status, 400);
    const tooLongUtf8Payload = await tooLongUtf8Response.json() as { error?: string };
    assert.match(tooLongUtf8Payload.error ?? "", /72 байт/);

    const exactly72BytesResponse = await signup("byte-limit@example.test", "я".repeat(36));
    assert.equal(exactly72BytesResponse.status, 201);

    const responses = await Promise.all([
      signup("student@example.test"),
      signup("STUDENT@example.test"),
    ]);
    assert.deepEqual(responses.map((response) => response.status).sort(), [201, 409]);

    const createdResponse = responses.find((response) => response.status === 201);
    assert.ok(createdResponse);
    const payload = await createdResponse.json() as {
      user?: { id: string; email: string; role: string; passwordHash?: string };
      error?: string;
    };
    assert.equal(payload.user?.email, "student@example.test");
    assert.equal(payload.user?.role, "STUDENT");
    assert.ok(payload.user?.id);
    assert.equal("passwordHash" in (payload.user ?? {}), false);

    const storedUsers = JSON.parse(await readFile(usersFile, "utf8")) as Array<{
      email: string;
      passwordHash: string;
      role: string;
    }>;
    assert.equal(storedUsers.length, 2);
    const storedStudent = storedUsers.find((user) => user.email === "student@example.test");
    assert.ok(storedStudent);
    assert.match(storedStudent.passwordHash, /^\$2[aby]\$/);
    assert.equal(storedStudent.role, "STUDENT");
    assert.ok(storedUsers.every((user) => /^\$2[aby]\$/.test(user.passwordHash)));
    assert.equal((await stat(usersFile)).mode & 0o777, 0o600);

    const authenticatedUser = await authorizeCredentials({
      email: "STUDENT@example.test",
      password: validPassword,
      csrfToken: "next-auth-csrf-token",
      callbackUrl: "/dashboard",
      json: "true",
    });
    assert.equal(authenticatedUser?.id, payload.user?.id);
    assert.equal(authenticatedUser?.role, "STUDENT");
    assert.equal(await authorizeCredentials({
      email: "student@example.test",
      password: "incorrect-password",
    }), null);
    assert.equal(await authorizeCredentials({
      email: "student@example.test",
      password: "я".repeat(37),
    }), null);
  } finally {
    if (previousDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousDatabaseUrl;
    if (previousUsersFile === undefined) delete process.env.AUTH_USERS_FILE;
    else process.env.AUTH_USERS_FILE = previousUsersFile;
    await rm(temporaryDirectory, { recursive: true, force: true });
  }
});

test("signup falls back to local JSON storage when PostgreSQL refuses connections in development", async () => {
  const previousDatabaseUrl = process.env.DATABASE_URL;
  const previousUsersFile = process.env.AUTH_USERS_FILE;
  const temporaryDirectory = await mkdtemp(join(tmpdir(), "ege-auth-fallback-test-"));
  const usersFile = join(temporaryDirectory, "users.json");
  const databaseUrl = `postgresql://127.0.0.1:1/local-fallback-${Date.now()}`;
  const userDelegate = prisma.user as unknown as {
    findUnique: (...args: unknown[]) => Promise<unknown>;
  };
  const previousFindUnique = userDelegate.findUnique;

  process.env.DATABASE_URL = databaseUrl;
  process.env.AUTH_USERS_FILE = usersFile;
  userDelegate.findUnique = async () => {
    throw Object.assign(new Error("connect ECONNREFUSED 127.0.0.1:5432"), { code: "ECONNREFUSED" });
  };

  try {
    const response = await POST(new NextRequest("http://localhost/api/auth/signup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "fallback@example.test", password: "abc12345" }),
    }));
    assert.equal(response.status, 201);
    assert.equal(isAuthDatabaseConfigured(), false);

    const authenticatedUser = await authorizeCredentials({
      email: "fallback@example.test",
      password: "abc12345",
    });
    assert.ok(authenticatedUser);
    assert.equal(authenticatedUser.email, "fallback@example.test");

    const storedUsers = JSON.parse(await readFile(usersFile, "utf8")) as Array<{ email: string }>;
    assert.deepEqual(storedUsers.map((user) => user.email), ["fallback@example.test"]);
  } finally {
    userDelegate.findUnique = previousFindUnique;
    if (previousDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousDatabaseUrl;
    if (previousUsersFile === undefined) delete process.env.AUTH_USERS_FILE;
    else process.env.AUTH_USERS_FILE = previousUsersFile;
    await rm(temporaryDirectory, { recursive: true, force: true });
  }
});
