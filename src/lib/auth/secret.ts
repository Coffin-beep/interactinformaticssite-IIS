import { randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

interface ResolveNextAuthSecretOptions {
  configuredSecret?: string;
  nodeEnv?: string;
  secretFilePath?: string;
}

function isNodeErrorWithCode(error: unknown, code: string): error is NodeJS.ErrnoException {
  return error instanceof Error && "code" in error && error.code === code;
}

function readLocalSecret(secretFilePath: string): string | undefined {
  try {
    return readFileSync(secretFilePath, "utf8").trim() || undefined;
  } catch (error) {
    if (isNodeErrorWithCode(error, "ENOENT")) return undefined;
    throw error;
  }
}

function createLocalSecret(secretFilePath: string): string {
  mkdirSync(dirname(secretFilePath), { recursive: true, mode: 0o700 });

  const existingSecret = readLocalSecret(secretFilePath);
  if (existingSecret) return existingSecret;

  const generatedSecret = randomBytes(32).toString("base64url");
  try {
    writeFileSync(secretFilePath, `${generatedSecret}\n`, {
      encoding: "utf8",
      flag: "wx",
      mode: 0o600,
    });
    return generatedSecret;
  } catch (error) {
    if (!isNodeErrorWithCode(error, "EEXIST")) {
      throw new Error("Could not create the local NextAuth secret file.", { cause: error });
    }

    // Another worker may have created the secret between the initial read and this write.
    const secretCreatedByAnotherWorker = readLocalSecret(secretFilePath);
    if (secretCreatedByAnotherWorker) return secretCreatedByAnotherWorker;

    // Repair an empty file left by an interrupted local development process.
    writeFileSync(secretFilePath, `${generatedSecret}\n`, {
      encoding: "utf8",
      mode: 0o600,
    });
    return generatedSecret;
  }
}

/**
 * Use an explicit secret when configured. For local development, persist a random
 * secret outside Git so NextAuth can encrypt sessions across server restarts.
 * Production must supply NEXTAUTH_SECRET explicitly.
 */
export function resolveNextAuthSecret(options: ResolveNextAuthSecretOptions = {}): string | undefined {
  const configuredSecret = (options.configuredSecret ?? process.env.NEXTAUTH_SECRET)?.trim();
  if (configuredSecret) return configuredSecret;

  const nodeEnv = options.nodeEnv ?? process.env.NODE_ENV;
  if (nodeEnv === "production") return undefined;

  const secretFilePath = options.secretFilePath ?? resolve(process.cwd(), ".data", "nextauth-secret");
  return createLocalSecret(secretFilePath);
}
