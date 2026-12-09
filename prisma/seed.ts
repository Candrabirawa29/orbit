import "dotenv/config";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  console.log("Orbit seed placeholder: Fase 1 akan mengisi seeder RoutineTemplate SYSTEM & demo non-PII.");
  // Verifikasi koneksi/klien Prisma tanpa menulis data 1-B atau PII.
  void prisma;
}

main()
  .catch((error) => {
    console.error("Seed error:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
