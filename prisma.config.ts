import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { loadEnvFile } from "node:process";
import { defineConfig } from "prisma/config";

try {
  loadEnvFile(".env");
} catch (error) {
  if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) throw error;
}

const hasDatabaseUrl = Boolean(process.env.DATABASE_URL);
const connectionString =
  process.env.DATABASE_URL ??
  "postgresql://postgres:postgres@localhost:5432/ege_prep?schema=public";
process.env.DATABASE_URL ??= connectionString;

const sharedConfig = {
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
};

export default defineConfig(
  hasDatabaseUrl
    ? {
        ...sharedConfig,
        engine: "classic",
        datasource: { url: connectionString },
      }
    : {
        ...sharedConfig,
        experimental: { adapter: true },
        engine: "js",
        adapter: async () => new PrismaPg(new Pool({ connectionString })),
      },
);
