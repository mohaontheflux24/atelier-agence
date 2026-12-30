import { db } from "./db";

export type ActivityType =
  | "CLIENT_CREATED" | "CLIENT_UPDATED" | "PROJECT_CREATED" | "PROJECT_STATUS" | "QUOTE_CREATED" | "QUOTE_STATUS"
  | "SITE_GENERATED" | "SITE_EDITED" | "SITE_PUBLISHED" | "DEPLOY_FAILED" | "PAYMENT_RECORDED" | "PROJECT_DONE"
  | "INTAKE_SENT" | "INTAKE_SUBMITTED" | "REVISION_REQUESTED" | "REVISION_DONE" | "SITE_APPROVED" | "NFC_UPDATED"
  | "FORM_SUBMISSION" | "STOCK_SHOP_CREATED";

export async function logActivity(type: ActivityType, message: string, refs: { clientId?: string | null; projectId?: string | null; meta?: object } = {}) {
  try {
    await db.activity.create({
      data: { type, message, clientId: refs.clientId ?? null, projectId: refs.projectId ?? null, meta: (refs.meta ?? {}) as object },
    });
  } catch (e) {
    console.error("[activity] échec d'enregistrement", e);
  }
}
