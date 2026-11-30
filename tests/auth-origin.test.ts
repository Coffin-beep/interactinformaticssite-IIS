import assert from "node:assert/strict";
import { test } from "node:test";
import { configurePreviewAuthOrigin } from "@/lib/auth/origin";

test("E2B preview trusts its forwarded HTTPS host instead of a copied localhost URL", () => {
  const environment: NodeJS.ProcessEnv = {
    NODE_ENV: "development",
    E2B_SANDBOX: "true",
    NEXTAUTH_URL: "http://localhost:3000",
  };

  configurePreviewAuthOrigin(environment);

  assert.equal(environment.AUTH_TRUST_HOST, "true");
  assert.equal(environment.NEXTAUTH_URL, undefined);
});

test("E2B preview preserves an explicit public HTTPS origin", () => {
  const environment: NodeJS.ProcessEnv = {
    NODE_ENV: "development",
    E2B_SANDBOX: "true",
    NEXTAUTH_URL: "https://preview.example.test",
  };

  configurePreviewAuthOrigin(environment);

  assert.equal(environment.AUTH_TRUST_HOST, "true");
  assert.equal(environment.NEXTAUTH_URL, "https://preview.example.test");
});

test("ordinary local/production configurations are left unchanged", () => {
  const environment: NodeJS.ProcessEnv = {
    NODE_ENV: "development",
    NEXTAUTH_URL: "http://localhost:3000",
  };

  configurePreviewAuthOrigin(environment);

  assert.equal(environment.AUTH_TRUST_HOST, undefined);
  assert.equal(environment.NEXTAUTH_URL, "http://localhost:3000");
});
