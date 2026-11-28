/* Initialisation manuelle de la base (facultatif : elle est aussi faite automatiquement au démarrage). */
import { PrismaClient } from "@prisma/client";
import { seedDatabase } from "../src/lib/seed";

const db = new PrismaClient();
seedDatabase(db).catch((e) => { console.error(e); process.exit(1); }).finally(() => db.$disconnect());
