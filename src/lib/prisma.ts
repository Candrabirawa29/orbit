import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

// Cache PrismaClient on globalThis in all environments (including production serverless)
// so separate route chunks inside the same worker share one connection pool.
globalForPrisma.prisma = prisma;

export default prisma;
