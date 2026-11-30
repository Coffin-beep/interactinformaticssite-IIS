import assert from "node:assert/strict";
import { test } from "node:test";
import { createAuthCookies, getAuthCookieSettings, shouldUseSecureAuthCookies } from "@/lib/auth/cookies";

test("embedded preview cookies are secure and partitioned for third-party sessions", () => {
  const cookies = createAuthCookies(true, true);

  assert.equal(cookies.sessionToken.name, "__Secure-next-auth.session-token");
  assert.equal(cookies.sessionToken.options?.secure, true);
  assert.equal(cookies.sessionToken.options?.sameSite, "none");
  assert.equal(cookies.sessionToken.options?.path, "/");
  assert.equal(cookies.sessionToken.options?.partitioned, true);

  assert.equal(cookies.csrfToken.name, "__Host-next-auth.csrf-token");
  assert.equal(cookies.csrfToken.options?.secure, true);
  assert.equal(cookies.csrfToken.options?.sameSite, "none");
  assert.equal(cookies.csrfToken.options?.path, "/");
  assert.equal(cookies.csrfToken.options?.partitioned, true);

  assert.equal(cookies.callbackUrl.options?.secure, true);
  assert.equal(cookies.callbackUrl.options?.sameSite, "none");
  assert.equal(cookies.callbackUrl.options?.partitioned, true);
});

test("ordinary HTTP localhost keeps lax, non-secure, unpartitioned cookies", () => {
  const cookies = createAuthCookies(false);

  assert.equal(cookies.sessionToken.name, "next-auth.session-token");
  assert.equal(cookies.sessionToken.options?.secure, false);
  assert.equal(cookies.sessionToken.options?.sameSite, "lax");
  assert.equal("partitioned" in (cookies.sessionToken.options ?? {}), false);
});

test("cookie policy recognizes local HTTP, HTTPS, production, and Arena preview contexts", () => {
  assert.deepEqual(getAuthCookieSettings("development", "http://localhost:3000", "", ""), {
    secure: false,
    partitioned: false,
  });
  assert.deepEqual(getAuthCookieSettings("development", "https://preview.example.test", "", ""), {
    secure: true,
    partitioned: false,
  });
  assert.deepEqual(getAuthCookieSettings("production", "http://localhost:3000", "false", ""), {
    secure: true,
    partitioned: false,
  });
  assert.deepEqual(getAuthCookieSettings("development", "", "true", ""), {
    secure: true,
    partitioned: true,
  });
  assert.deepEqual(getAuthCookieSettings("development", "", "", "true"), {
    secure: true,
    partitioned: true,
  });

  assert.equal(shouldUseSecureAuthCookies("development", "http://localhost:3000", "", ""), false);
  assert.equal(shouldUseSecureAuthCookies("development", "", "", "true"), true);
});
