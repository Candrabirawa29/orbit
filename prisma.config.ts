import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
dotenv.config({ path: ".env" });
import { defineConfig } from "prisma/config";

const isGenerateCommand = process.argv.includes("generate");
const configuredUrl = process.env.DIRECT_URL?.trim() || process.env.DATABASE_URL?.trim();
const url =
  configuredUrl ||
  (isGenerateCommand ? "postgresql://postgres:postgres@localhost:5432/postgres" : undefined);

if (!url) throw new Error("DIRECT_URL / DATABASE_URL belum di-set");

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "npx tsx prisma/seed.ts",
  },
  engine: "classic",
  datasource: { url },
});