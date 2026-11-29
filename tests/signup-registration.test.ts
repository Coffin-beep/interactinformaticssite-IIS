import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { NextRequest } from "next/server";
import { POST } from "@/app/api/auth/signup/route";
import { authorizeCredentials } from "@/lib/auth";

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

    const tooShortResponse = await signup("too-short@example.test", "1234567");
    assert.equal(tooShortResponse.status, 400);
    const tooShortPayload = await tooShortResponse.json() as { error?: string };
    assert.match(tooShortPayload.error ?? "", /не менее 8 символов/);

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
    assert.equal(storedUsers.length, 1);
    assert.equal(storedUsers[0].email, "student@example.test");
    assert.match(storedUsers[0].passwordHash, /^\$2[aby]\$/);
    assert.equal(storedUsers[0].role, "STUDENT");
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
  } finally {
    if (previousDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousDatabaseUrl;
    if (previousUsersFile === undefined) delete process.env.AUTH_USERS_FILE;
    else process.env.AUTH_USERS_FILE = previousUsersFile;
    await rm(temporaryDirectory, { recursive: true, force: true });
  }
});
