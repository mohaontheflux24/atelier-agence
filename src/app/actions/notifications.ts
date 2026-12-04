"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { assertAdmin } from "@/lib/auth";
import { fd, run, type ActionResult } from "@/lib/action";
import { parseBrief } from "@/lib/brief";
import { safeParseSiteDoc } from "@/lib/site/schema";
import { getSettings } from "@/lib/queries";
import { telegramBotReady, telegramRecentChats, notifyNewSubmission, sendTelegram } from "@/lib/notify";

function metaOf(doc: unknown) {
  const p = safeParseSiteDoc(doc);
  return p.success ? p.data.meta : null;
}

/** Enregistre l'email qui reçoit les alertes de réservation (défaut : email du site). */
export async function saveNotifyEmail(projectId: string, form: FormData): Promise<ActionResult> {
  return run(async () => {
    await assertAdmin();
    const email = fd(form).s("notifyEmail").slice(0, 160);
    const p = await db.project.findUniqueOrThrow({ where: { id: projectId } });
    await db.project.update({ where: { id: projectId }, data: { brief: { ...parseBrief(p.brief), notifyEmail: email } as object } });
    revalidatePath(`/projets/${projectId}`);
    return { ok: true, message: email ? "Email d'alerte enregistré" : "Email d'alerte retiré (l'email du site sera utilisé)" };
  });
}

/**
 * Connecte le Telegram du destinataire : récupère la personne ayant écrit au
 * robot le plus récemment et enregistre son identifiant sur le projet.
 */
export async function connectProjectTelegram(projectId: string): Promise<ActionResult<{ name: string }>> {
  return run<{ name: string }>(async () => {
    await assertAdmin();
    if (!telegramBotReady()) return { ok: false, message: "Robot Telegram non configuré (clé TELEGRAM_BOT_TOKEN manquante)." };
    const chats = await telegramRecentChats();
    if (chats.length === 0) return { ok: false, message: "Personne n'a encore écrit au robot. Demandez au destinataire d'ouvrir le bot et d'envoyer « /start », puis réessayez." };
    const latest = chats[0];
    const p = await db.project.findUniqueOrThrow({ where: { id: projectId }, include: { site: true } });
    await db.project.update({ where: { id: projectId }, data: { brief: { ...parseBrief(p.brief), telegramChatId: latest.chatId } as object } });
    const name = p.site ? (metaOf(p.site.doc)?.businessName || p.name) : p.name;
    await sendTelegram(`✅ Alertes de réservation activées pour « ${name} ». Vous recevrez ici un message à chaque nouveau contact.`, latest.chatId);
    revalidatePath(`/projets/${projectId}`);
    return { ok: true, message: `Telegram connecté : ${latest.name}`, data: { name: latest.name } };
  });
}

/** Retire le destinataire Telegram du projet. */
export async function disconnectProjectTelegram(projectId: string): Promise<ActionResult> {
  return run(async () => {
    await assertAdmin();
    const p = await db.project.findUniqueOrThrow({ where: { id: projectId } });
    await db.project.update({ where: { id: projectId }, data: { brief: { ...parseBrief(p.brief), telegramChatId: "" } as object } });
    revalidatePath(`/projets/${projectId}`);
    return { ok: true, message: "Telegram déconnecté" };
  });
}

/** Envoie une alerte de test (email + Telegram) aux destinataires du projet. */
export async function sendTestNotification(projectId: string): Promise<ActionResult> {
  return run(async () => {
    await assertAdmin();
    const p = await db.project.findUniqueOrThrow({ where: { id: projectId }, include: { site: true, client: true } });
    const meta = p.site ? metaOf(p.site.doc) : null;
    const b = parseBrief(p.brief);
    const s = await getSettings();
    const r = await notifyNewSubmission({
      businessName: meta?.businessName || p.name,
      type: "reservation", page: "Test",
      data: { Nom: "Client test", Téléphone: "+32 470 00 00 00", Message: "Ceci est une alerte de test." },
      email: b.notifyEmail || meta?.email || p.client?.email || s.email || null,
      phone: meta?.phone || meta?.whatsapp || p.client?.phone || s.phone || null,
      country: s.country,
      telegramChatId: b.telegramChatId || null,
    });
    const sent = [r.email && "email", r.telegram && "Telegram", r.sms && "SMS"].filter(Boolean).join(" + ");
    return { ok: !!sent, message: sent ? `Test envoyé (${sent}) ✅` : "Aucune alerte envoyée : vérifiez qu'un canal est configuré et qu'un destinataire est défini." };
  });
}
