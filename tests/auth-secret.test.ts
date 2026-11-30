import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { resolveNextAuthSecret } from "@/lib/auth/secret";

test("uses an explicitly configured NextAuth secret", () => {
  assert.equal(resolveNextAuthSecret({
    configuredSecret: "configured-secret",
    nodeEnv: "production",
  }), "configured-secret");
});

test("persists a random local secret when NextAuth secret is omitted", async () => {
  const temporaryDirectory = await mkdtemp(join(tmpdir(), "nextauth-secret-test-"));
  const secretFilePath = join(temporaryDirectory, ".data", "nextauth-secret");
  const options = {
    configuredSecret: " ",
    nodeEnv: "development",
    secretFilePath,
  };

  try {
    const firstSecret = resolveNextAuthSecret(options);
    const secondSecret = resolveNextAuthSecret(options);

    assert.ok(firstSecret);
    assert.equal(Buffer.byteLength(firstSecret, "utf8"), 43);
    assert.equal(secondSecret, firstSecret);
    assert.equal(await readFile(secretFilePath, "utf8"), `${firstSecret}\n`);
    assert.equal((await stat(secretFilePath)).mode & 0o777, 0o600);
  } finally {
    await rm(temporaryDirectory, { recursive: true, force: true });
  }
});

test("does not silently generate a secret for production", async () => {
  const temporaryDirectory = await mkdtemp(join(tmpdir(), "nextauth-production-secret-test-"));
  const secretFilePath = join(temporaryDirectory, "nextauth-secret");

  try {
    assert.equal(resolveNextAuthSecret({
      configuredSecret: "",
      nodeEnv: "production",
      secretFilePath,
    }), undefined);
    await assert.rejects(stat(secretFilePath), { code: "ENOENT" });
  } finally {
    await rm(temporaryDirectory, { recursive: true, force: true });
  }
});
