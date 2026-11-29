import assert from "node:assert/strict";
import { test } from "node:test";
import { NextRequest } from "next/server";
import { POST } from "@/app/api/auth/signup/route";

test("signup returns a clear service-unavailable response when PostgreSQL is not configured", async () => {
  const originalDatabaseUrl = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;

  try {
    const request = new NextRequest("http://localhost/api/auth/signup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "student@example.test", password: "local-test-password-123" }),
    });

    const response = await POST(request);
    const payload = await response.json() as { error?: string };

    assert.equal(response.status, 503);
    assert.match(payload.error ?? "", /PostgreSQL не настроен/);
  } finally {
    if (originalDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = originalDatabaseUrl;
  }
});
