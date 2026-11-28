import { notFound } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/queries";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { submitIntake } from "@/app/actions/intake";
import type { IntakeQuestion } from "@/lib/intake/questions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Informations pour votre site", robots: { index: false, follow: false } };

export default async function IntakePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const f = await db.intakeForm.findUnique({ where: { token }, include: { project: { include: { client: true } } } });
  if (!f) notFound();
  const s = await getSettings();
  if (f.status === "SENT") await db.intakeForm.update({ where: { id: f.id }, data: { status: "OPENED" } });
  const expired = !!f.expiresAt && f.expiresAt < new Date();
  const done = f.status === "SUBMITTED" || f.status === "IMPORTED";
  const questions = f.questions as unknown as IntakeQuestion[];
  const groups = Array.from(new Set(questions.map((q) => q.group)));
  const prefill: Record<string, string> = { businessName: f.project.client.company, phone: f.project.client.phone, email: f.project.client.email, city: f.project.client.city, address: f.project.client.address, postalCode: f.project.client.postalCode, contactName: `${f.project.client.firstName} ${f.project.client.lastName}`.trim() };

  return (
    <main className="min-h-screen bg-canvas">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-5 py-4">
          <span className="text-[14px] font-semibold">{s.agencyName}</span>
          {s.phone && <a href={`tel:${s.phone}`} className="text-[13px] text-mute">{s.phone}</a>}
        </div>
      </header>
      <div className="mx-auto max-w-2xl px-5 py-8 sm:py-12">
        {done ? (
          <div className="rounded-2xl border border-line bg-white p-8 text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-success" />
            <h1 className="mt-4 text-[22px] font-semibold tracking-[-0.02em]">Merci, c&apos;est bien reçu !</h1>
            <p className="mt-2 text-[14px] text-ink-2">Nous avons toutes vos informations pour créer votre site. Nous revenons vers vous très vite avec une première version.</p>
          </div>
        ) : expired ? (
          <div className="rounded-2xl border border-line bg-white p-8 text-center"><h1 className="text-[20px] font-semibold">Ce lien a expiré</h1><p className="mt-2 text-[14px] text-ink-2">Contactez-nous pour en recevoir un nouveau{s.phone ? ` : ${s.phone}` : "."}</p></div>
        ) : (
          <>
            <h1 className="text-[26px] font-semibold leading-tight tracking-[-0.025em]">{f.title}</h1>
            <p className="mt-2 text-[14.5px] text-ink-2">Quelques informations pour créer le site de <b>{f.project.client.company}</b>. Comptez 5 à 10 minutes. Seuls les champs marqués * sont obligatoires : répondez simplement, nous nous occupons du reste.</p>
            <ActionForm action={submitIntake.bind(null, token)} className="mt-8 space-y-6">
              {groups.map((g) => (
                <fieldset key={g} className="rounded-2xl border border-line bg-white p-5 sm:p-6">
                  <legend className="sr-only">{g}</legend>
                  <h2 className="mb-5 text-[15px] font-semibold">{g}</h2>
                  <div className="space-y-5">
                    {questions.filter((q) => q.group === g).map((q) => <Question key={q.id} q={q} prefill={prefill[q.id]} />)}
                  </div>
                </fieldset>
              ))}
              <div className="rounded-2xl border border-line bg-white p-5">
                <p className="mb-4 text-[12.5px] text-mute">Vos informations sont utilisées uniquement pour la création de votre site.</p>
                <SubmitButton size="lg" variant="accent" className="w-full" pendingLabel="Envoi en cours…">Envoyer mes informations</SubmitButton>
              </div>
            </ActionForm>
          </>
        )}
      </div>
    </main>
  );
}

function Question({ q, prefill }: { q: IntakeQuestion; prefill?: string }) {
  const label = <span className="mb-1.5 block text-[14px] font-medium">{q.label}{q.required && <span className="text-danger"> *</span>}</span>;
  const help = q.help && <span className="mt-1.5 block text-[12.5px] text-mute">{q.help}</span>;
  const cls = "field text-[15px] py-2.5";
  if (q.type === "multi") return (
    <fieldset><legend>{label}</legend><div className="flex flex-wrap gap-2">{q.options?.map((o) => (
      <label key={o} className="cursor-pointer"><input type="checkbox" name={q.id} value={o} className="peer sr-only" /><span className="inline-flex h-10 items-center rounded-full border border-line px-4 text-[13.5px] transition-colors peer-checked:border-accent peer-checked:bg-accent-soft peer-checked:text-accent peer-focus-visible:ring-2 peer-focus-visible:ring-accent/30">{o}</span></label>
    ))}</div>{help}</fieldset>
  );
  if (q.type === "select") return <label className="block">{label}<select name={q.id} required={q.required} className={cls} defaultValue=""><option value="" disabled>Choisir…</option>{q.options?.map((o) => <option key={o}>{o}</option>)}</select>{help}</label>;
  if (q.type === "textarea") return <label className="block">{label}<textarea name={q.id} required={q.required} rows={4} placeholder={q.placeholder} defaultValue={prefill} className={cls} />{help}</label>;
  if (q.type === "logo") return <label className="block">{label}<input type="file" name="logo" accept="image/*" className="field py-2 text-[14px]" />{help}</label>;
  if (q.type === "photos") return <label className="block">{label}<input type="file" name="photos" accept="image/*" multiple className="field py-2 text-[14px]" />{help}</label>;
  const type = q.type === "tel" ? "tel" : q.type === "email" ? "email" : q.type === "url" ? "url" : "text";
  return <label className="block">{label}<input name={q.id} type={type} required={q.required} placeholder={q.placeholder ?? (type === "url" ? "https://" : undefined)} defaultValue={prefill} className={cls} autoComplete={q.id === "email" ? "email" : q.id === "phone" ? "tel" : undefined} />{help}</label>;
}
