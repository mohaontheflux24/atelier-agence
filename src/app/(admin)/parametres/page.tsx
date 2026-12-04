import { CheckCircle2, CircleDashed } from "lucide-react";
import { PageHeader, Panel } from "@/components/ui/page";
import { ActionButton, ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Field, Input, MoneyInput, Textarea } from "@/components/ui/fields";
import { saveAgency, saveCommercial, changePassword, testAI, testImages, testVercel } from "@/app/actions/settings";
import { getSettings, revisionRules } from "@/lib/queries";
import { aiStatus } from "@/lib/ai/claude";
import { imageStatus } from "@/lib/images/provider";
import { deployStatus } from "@/lib/deploy/vercel";
import { emailConfigured, smsConfigured, telegramConfigured } from "@/lib/notify";
import { stockConfigured } from "@/lib/images/pexels";
import { fileUrl } from "@/lib/storage";
import { appUrl } from "@/lib/utils";

export const metadata = { title: "Paramètres" };

export default async function SettingsPage() {
  const s = await getSettings();
  const r = revisionRules(s);
  const ai = aiStatus(), img = imageStatus(), dep = deployStatus();
  const integrations = [
    { name: "IA — création et édition de sites", ok: ai.configured, detail: ai.configured ? `Modèle : ${ai.model}` : "Variable ANTHROPIC_API_KEY manquante", test: ai.configured ? testAI : null },
    { name: "IA — génération d'images", ok: img.configured, detail: img.configured ? `Fournisseur : ${img.provider === "gemini" ? "Google Gemini (Nano Banana)" : img.provider}` : img.provider === "gemini" ? "Variable GEMINI_API_KEY manquante (IMAGE_PROVIDER=gemini)" : "Variable OPENAI_API_KEY manquante (IMAGE_PROVIDER=openai). Alternative gratuite : IMAGE_PROVIDER=gemini + GEMINI_API_KEY", test: img.configured ? testImages : null },
    { name: "Publication (Vercel)", ok: dep.configured, detail: dep.configured ? "Déploiements et domaines via l'API Vercel" : "Variable VERCEL_TOKEN manquante — export ZIP disponible", test: dep.configured ? testVercel : null },
    { name: "Alerte email (nouveau contact/réservation)", ok: emailConfigured(), detail: emailConfigured() ? "Le propriétaire du site est prévenu par email à chaque formulaire reçu" : "Variable RESEND_API_KEY manquante (et NOTIFY_FROM = expéditeur vérifié)" },
    { name: "Alerte Telegram (gratuite, instantanée sur téléphone)", ok: telegramConfigured(), detail: telegramConfigured() ? "Alerte instantanée gratuite à chaque formulaire reçu" : "Variables TELEGRAM_BOT_TOKEN et TELEGRAM_CHAT_ID manquantes (gratuit, voir guide)" },
    { name: "Alerte SMS (payante — Twilio)", ok: smsConfigured(), detail: smsConfigured() ? "SMS envoyé à chaque formulaire reçu" : "Optionnel (payant) : TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM" },
    { name: "Banque de photos pro (Pexels)", ok: stockConfigured(), detail: stockConfigured() ? "Recherche de photos libres de droits dans l'éditeur" : "Variable PEXELS_API_KEY manquante (clé gratuite sur pexels.com/api)" },
    { name: "Paiements (Stripe)", ok: false, detail: process.env.STRIPE_SECRET_KEY ? "Clé présente — intégration non activée dans cette version" : "Non activé : encaissements enregistrés manuellement" },
    { name: "URL publique de l'outil", ok: !!process.env.APP_URL, detail: `${appUrl()} — utilisée pour les liens clients et les formulaires des sites` },
  ];
  return (
    <>
      <PageHeader title="Paramètres" description="Identité commerciale, devis, règles de modifications et intégrations." />
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Identité de l'agence" description="Affichée sur les devis, factures et pages client.">
          <ActionForm action={saveAgency} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Nom commercial"><Input name="agencyName" defaultValue={s.agencyName} required /></Field>
              <Field label="Raison sociale"><Input name="legalName" defaultValue={s.legalName} /></Field>
              <Field label="Votre nom"><Input name="ownerName" defaultValue={s.ownerName} /></Field>
              <Field label="Site web"><Input name="website" defaultValue={s.website} /></Field>
              <Field label="Email"><Input name="email" type="email" defaultValue={s.email} /></Field>
              <Field label="Téléphone"><Input name="phone" defaultValue={s.phone} /></Field>
              <Field label="Adresse" className="sm:col-span-2"><Input name="address" defaultValue={s.address} /></Field>
              <Field label="Pays (mentions légales)">
                <select name="country" defaultValue={s.country} className="field h-9 text-[13px]"><option value="BE">Belgique</option><option value="FR">France</option></select>
              </Field>
              <Field label={s.country === "FR" ? "SIRET" : "N° d'entreprise (BCE)"} hint={s.country === "FR" ? undefined : "Ex : 0123.456.789"}><Input name="siret" defaultValue={s.siret} /></Field>
              <Field label="N° TVA" hint={s.country === "FR" ? undefined : "Ex : BE0123456789"}><Input name="vatNumber" defaultValue={s.vatNumber} /></Field>
              <Field label="Taux de TVA (%)" hint="0 si franchise de TVA"><Input name="vatRate" inputMode="decimal" defaultValue={(s.vatRate / 100).toString().replace(".", ",")} /></Field>
              <Field label="IBAN (factures)"><Input name="iban" defaultValue={s.iban} /></Field>
            </div>
            <Field label="Mention TVA"><Input name="vatMention" defaultValue={s.vatMention} /></Field>
            <Field label="Logo (PNG ou JPG pour les PDF)">{s.logoPath && <img src={fileUrl(s.logoPath)} alt="" className="mb-2 h-10 rounded border border-line object-contain p-1" />}<Input name="logo" type="file" accept="image/png,image/jpeg" className="py-1.5" /></Field>
            <SubmitButton>Enregistrer</SubmitButton>
          </ActionForm>
        </Panel>
        <div className="space-y-5">
          <Panel title="Intégrations" description="Les clés se configurent dans les variables d'environnement, jamais dans l'interface ni dans le code.">
            <ul className="divide-y divide-line-2">
              {integrations.map((i) => (
                <li key={i.name} className="flex items-start gap-3 py-2.5 text-[13px]">
                  {i.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" /> : <CircleDashed className="mt-0.5 h-4 w-4 shrink-0 text-faint" />}
                  <div className="min-w-0 flex-1"><div className="font-medium">{i.name}</div><div className="text-[12px] text-mute">{i.detail}</div></div>
                  {"test" in i && i.test && <ActionButton action={i.test}>Tester</ActionButton>}
                </li>
              ))}
            </ul>
          </Panel>
          <Panel title="Mot de passe">
            <ActionForm action={changePassword} resetOnSuccess className="space-y-3">
              <Field label="Mot de passe actuel"><Input name="current" type="password" required autoComplete="current-password" /></Field>
              <div className="grid grid-cols-2 gap-3"><Field label="Nouveau"><Input name="next" type="password" required minLength={10} autoComplete="new-password" /></Field><Field label="Confirmation"><Input name="confirm" type="password" required autoComplete="new-password" /></Field></div>
              <SubmitButton variant="secondary">Modifier</SubmitButton>
            </ActionForm>
          </Panel>
        </div>
        <Panel title="Devis, factures & modifications" className="lg:col-span-2">
          <ActionForm action={saveCommercial} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
              <Field label="Préfixe devis"><Input name="quotePrefix" defaultValue={s.quotePrefix} /></Field>
              <Field label="Préfixe factures"><Input name="invoicePrefix" defaultValue={s.invoicePrefix} /></Field>
              <Field label="Validité devis (jours)"><Input name="quoteValidityDays" type="number" min={1} defaultValue={s.quoteValidityDays} /></Field>
              <Field label="Acompte (%)"><Input name="depositPercent" type="number" min={0} max={100} defaultValue={s.depositPercent} /></Field>
              <Field label="Délai par défaut (jours)"><Input name="defaultDeliveryDays" type="number" min={1} defaultValue={s.defaultDeliveryDays} /></Field>
              <Field label="Modification supplémentaire"><MoneyInput name="extraRevisionPrice" defaultValue={s.extraRevisionPrice} /></Field>
            </div>
            <Field label="Conditions générales des devis"><Textarea name="quoteConditions" rows={4} defaultValue={s.quoteConditions} /></Field>
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Ce qui compte comme UNE modification (une ligne par règle)"><Textarea name="rulesIncluded" rows={6} defaultValue={r.included.join("\n")} /></Field>
              <Field label="Hors modifications gratuites — supplément ou devis"><Textarea name="rulesExcluded" rows={6} defaultValue={r.excluded.join("\n")} /></Field>
              <Field label="Règle de regroupement"><Textarea name="rulesGrouping" rows={3} defaultValue={r.grouping} /></Field>
              <Field label="Ne consomme jamais le quota"><Textarea name="rulesNotCounted" rows={3} defaultValue={r.notCounted.join("\n")} /></Field>
            </div>
            <SubmitButton>Enregistrer</SubmitButton>
          </ActionForm>
        </Panel>
      </div>
    </>
  );
}
