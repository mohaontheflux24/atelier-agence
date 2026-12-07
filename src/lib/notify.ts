import "server-only";

/**
 * Notifications sortantes (email + SMS) — par ex. quand un visiteur réserve un
 * appel ou envoie un message depuis un site publié.
 *
 * Aucune dépendance : appels HTTP directs.
 *  - EMAIL : Resend (RESEND_API_KEY, NOTIFY_FROM = expéditeur vérifié).
 *  - SMS   : Twilio (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM).
 * Si les clés manquent, les fonctions ne font rien (feature désactivée).
 * Tout est « best-effort » : une erreur d'envoi ne casse jamais l'appelant.
 */

export const emailConfigured = () => !!process.env.RESEND_API_KEY;
export const smsConfigured = () => !!(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM);
/** Telegram = alerte instantanée gratuite sur téléphone (équivalent SMS, sans coût). */
export const telegramConfigured = () => !!(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID);
/** Le robot Telegram est prêt (un token existe) — permet de connecter des destinataires par projet. */
export const telegramBotReady = () => !!process.env.TELEGRAM_BOT_TOKEN;

/** Personnes ayant récemment écrit au robot (pour récupérer leur identifiant de chat). */
export async function telegramRecentChats(): Promise<{ chatId: string; name: string }[]> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return [];
  try {
    const res = await withTimeout(fetch(`https://api.telegram.org/bot${token}/getUpdates?limit=30`));
    if (!res.ok) return [];
    const data = (await res.json()) as { result?: Array<Record<string, unknown>> };
    const map = new Map<string, string>();
    for (const u of data.result ?? []) {
      const msg = (u.message ?? u.my_chat_member ?? u.edited_message) as Record<string, unknown> | undefined;
      const c = (msg?.chat ?? {}) as Record<string, unknown>;
      if (c.id != null) {
        const name = [c.first_name, c.last_name].filter(Boolean).join(" ") || (c.username as string) || (c.title as string) || String(c.id);
        map.set(String(c.id), name);
      }
    }
    return [...map].map(([chatId, name]) => ({ chatId, name })).reverse();
  } catch { return []; }
}

async function withTimeout(p: Promise<Response>, ms = 6000): Promise<Response> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try { return await p; } finally { clearTimeout(t); }
}

/** Normalise un numéro vers le format international E.164 (+32…). country = "BE" | "FR". */
export function toE164(raw: string, country = "BE"): string | null {
  let n = (raw || "").replace(/[^\d+]/g, "");
  if (!n) return null;
  if (n.startsWith("+")) return /^\+\d{8,15}$/.test(n) ? n : null;
  if (n.startsWith("00")) n = "+" + n.slice(2);
  else if (n.startsWith("0")) n = (country === "FR" ? "+33" : "+32") + n.slice(1);
  else n = (country === "FR" ? "+33" : "+32") + n;
  return /^\+\d{8,15}$/.test(n) ? n : null;
}

export async function sendEmail(to: string, subject: string, html: string): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  if (!key || !to) return false;
  const from = process.env.NOTIFY_FROM || "Notifications <onboarding@resend.dev>";
  try {
    const res = await withTimeout(fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [to], subject, html }),
    }));
    return res.ok;
  } catch { return false; }
}

export async function sendSms(to: string, body: string): Promise<boolean> {
  const sid = process.env.TWILIO_ACCOUNT_SID, token = process.env.TWILIO_AUTH_TOKEN, from = process.env.TWILIO_FROM;
  if (!sid || !token || !from || !to) return false;
  try {
    const form = new URLSearchParams({ To: to, From: from, Body: body.slice(0, 1000) });
    const res = await withTimeout(fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: "POST",
      headers: { Authorization: "Basic " + Buffer.from(`${sid}:${token}`).toString("base64"), "Content-Type": "application/x-www-form-urlencoded" },
      body: form.toString(),
    }));
    return res.ok;
  } catch { return false; }
}

/** Envoie une alerte Telegram (gratuit) au chat configuré. `chatId` permet de viser un destinataire précis. */
export async function sendTelegram(text: string, chatId?: string): Promise<boolean> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chat = chatId || process.env.TELEGRAM_CHAT_ID;
  if (!token || !chat) return false;
  try {
    const res = await withTimeout(fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chat, text: text.slice(0, 3500), parse_mode: "HTML", disable_web_page_preview: true }),
    }));
    return res.ok;
  } catch { return false; }
}

const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c] || c));

const TYPE_LABEL: Record<string, string> = { reservation: "réservation d'appel", devis: "demande de devis", contact: "message" };

/**
 * Prévient le propriétaire du site (email + SMS) d'une nouvelle soumission de
 * formulaire. Best-effort : renvoie ce qui a été envoyé, sans jamais throw.
 */
export async function notifyNewSubmission(opts: {
  businessName: string;
  type: string;
  page?: string;
  data: Record<string, string>;
  email?: string | null;
  phone?: string | null;
  country?: string;
  telegramChatId?: string | null;
}): Promise<{ email: boolean; sms: boolean; telegram: boolean }> {
  const label = TYPE_LABEL[opts.type] || "message";
  const entries = Object.entries(opts.data).filter(([, v]) => v && v.trim());
  // Champs utiles pour rappeler le prospect, placés en tête.
  const findVal = (keys: string[]) => entries.find(([k]) => keys.some((x) => k.toLowerCase().includes(x)))?.[1] || "";
  const name = findVal(["nom", "name", "prénom", "prenom"]);
  const fromPhone = findVal(["tel", "phone", "gsm", "numéro", "numero", "whatsapp"]);

  let email = false, sms = false, telegram = false;

  if (opts.email && emailConfigured()) {
    const rows = entries.map(([k, v]) => `<tr><td style="padding:4px 12px 4px 0;color:#666;vertical-align:top">${esc(k)}</td><td style="padding:4px 0"><strong>${esc(v)}</strong></td></tr>`).join("");
    const html = `<div style="font-family:system-ui,Arial,sans-serif;max-width:520px;margin:auto">
      <h2 style="margin:0 0 4px">Nouvelle ${esc(label)}</h2>
      <p style="color:#666;margin:0 0 16px">Reçue via votre site ${esc(opts.businessName)}${opts.page ? ` (page : ${esc(opts.page)})` : ""}.</p>
      <table style="border-collapse:collapse;font-size:15px">${rows}</table>
      <p style="color:#999;font-size:12px;margin-top:20px">Répondez vite pour ne pas perdre ce contact. ${new Date().toLocaleString("fr-BE")}</p>
    </div>`;
    email = await sendEmail(opts.email, `📩 Nouvelle ${label} — ${opts.businessName}`, html);
  }

  if (opts.phone && smsConfigured()) {
    const to = toE164(opts.phone, opts.country);
    if (to) {
      const who = [name, fromPhone].filter(Boolean).join(" · ");
      const body = `${opts.businessName} : nouvelle ${label}${who ? ` de ${who}` : ""}. Consultez votre email pour le détail.`;
      sms = await sendSms(to, body);
    }
  }

  const tgChat = opts.telegramChatId || process.env.TELEGRAM_CHAT_ID;
  if (telegramBotReady() && tgChat) {
    const who = [name, fromPhone].filter(Boolean).join(" · ");
    const lines = entries.map(([k, v]) => `${esc(k)} : <b>${esc(v)}</b>`).join("\n");
    const text = `🔔 <b>Nouvelle ${esc(label)}</b> — ${esc(opts.businessName)}${opts.page ? ` (${esc(opts.page)})` : ""}\n${who ? `\n${esc(who)}\n` : ""}\n${lines}`;
    telegram = await sendTelegram(text, tgChat);
  }

  return { email, sms, telegram };
}

/**
 * Prévient l'agence qu'un prospect vient d'ouvrir (ou rouvrir) l'aperçu de son
 * site — le meilleur moment pour le relancer. Best-effort, ne throw jamais.
 * Destinataire = l'agence (TELEGRAM_CHAT_ID global en priorité), pas le client.
 */
export async function notifyPreviewViewed(opts: {
  company: string;
  firstView: boolean;
  email?: string | null;
  telegramChatId?: string | null;
}): Promise<{ email: boolean; telegram: boolean }> {
  const title = opts.firstView ? "Premier regard sur l'aperçu 👀" : "Le prospect a rouvert son aperçu 👀";
  const line = `${opts.company} vient de ${opts.firstView ? "ouvrir" : "rouvrir"} l'aperçu de son site.`;
  const tip = "C'est le bon moment pour le relancer.";
  let email = false, telegram = false;

  const tgChat = opts.telegramChatId || process.env.TELEGRAM_CHAT_ID;
  if (telegramBotReady() && tgChat) {
    telegram = await sendTelegram(`🔔 <b>${esc(title)}</b>\n\n${esc(line)}\n\n👉 ${esc(tip)}`, tgChat);
  }
  if (opts.email && emailConfigured()) {
    const html = `<div style="font-family:system-ui,Arial,sans-serif;max-width:520px;margin:auto">
      <h2 style="margin:0 0 8px">${esc(title)}</h2>
      <p style="font-size:15px;margin:0 0 12px">${esc(line)}</p>
      <p style="color:#666;font-size:13px">👉 ${esc(tip)} ${new Date().toLocaleString("fr-BE")}</p>
    </div>`;
    email = await sendEmail(opts.email, `👀 ${opts.company} regarde son site`, html);
  }
  return { email, telegram };
}
