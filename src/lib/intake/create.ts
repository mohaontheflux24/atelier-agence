import "server-only";
import type { Client, PrismaClient } from "@prisma/client";
import { token } from "@/lib/utils";
import { buildQuestions } from "./questions";

/** Crée un projet minimal + son formulaire de collecte pour un client. Renvoie le projet créé. */
export async function createIntakeProject(db: PrismaClient, c: Client) {
  const sector = c.sector || "";
  const { sectorKey, title, questions } = buildQuestions(sector);
  const p = await db.project.create({
    data: {
      name: `Site ${c.company}`, clientId: c.id, sector, siteType: "VITRINE_MULTI", status: "INFO_PENDING", brief: {}, siteName: c.company,
      tasks: { create: [{ title: "Récupérer les informations (formulaire client)" }, { title: "Préparer le devis" }, { title: "Générer le site" }] },
    },
  });
  await db.intakeForm.create({ data: { projectId: p.id, token: token(), title, sectorKey, questions: questions as object[], answers: {}, expiresAt: new Date(Date.now() + 30 * 86400000) } });
  return p;
}
