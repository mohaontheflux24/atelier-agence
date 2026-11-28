/* Choisit le moteur de base de données selon DATABASE_URL :
   postgres… -> PostgreSQL (en ligne) ; sinon -> SQLite (local). */
import { readFileSync, writeFileSync } from "node:fs";
const url = process.env.DATABASE_URL || "";
const provider = /^postgres(ql)?:\/\//i.test(url) ? "postgresql" : "sqlite";
const file = new URL("../prisma/schema.prisma", import.meta.url);
const src = readFileSync(file, "utf8");
const next = src.replace(/datasource db \{\s*provider = "(sqlite|postgresql)"/, (m) => m.replace(/"(sqlite|postgresql)"/, `"${provider}"`));
if (next !== src) { writeFileSync(file, next); console.log(`[db] moteur réglé sur ${provider}`); }
else console.log(`[db] moteur : ${provider}`);
