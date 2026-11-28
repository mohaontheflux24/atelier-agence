import type { Client } from "@prisma/client";
import { CLIENT_STATUSES, SECTORS } from "@/lib/constants";
import { Field, Input, Select, Textarea } from "@/components/ui/fields";
import { asRecord } from "@/lib/utils";

export function ClientFields({ c }: { c?: Client | null }) {
  const so = asRecord(c?.socials) as Record<string, string>;
  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Entreprise *" className="sm:col-span-2"><Input name="company" required defaultValue={c?.company} placeholder="Ex : Barber Shop du Centre" /></Field>
        <Field label="Prénom du contact"><Input name="firstName" defaultValue={c?.firstName} /></Field>
        <Field label="Nom du contact"><Input name="lastName" defaultValue={c?.lastName} /></Field>
        <Field label="Secteur d'activité" hint="Choisissez ou saisissez un métier libre">
          <Input name="sector" list="sector-list" defaultValue={c?.sector} placeholder="Barber, plombier, fleuriste…" />
          <datalist id="sector-list">{SECTORS.map((s) => <option key={s.key} value={s.label} />)}</datalist>
        </Field>
        <Field label="Statut">
          <Select name="status" defaultValue={c?.status ?? "PROSPECT"}>{CLIENT_STATUSES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}</Select>
        </Field>
        <Field label="Téléphone"><Input name="phone" type="tel" defaultValue={c?.phone} /></Field>
        <Field label="Email"><Input name="email" type="email" defaultValue={c?.email} /></Field>
        <Field label="Adresse" className="sm:col-span-2"><Input name="address" defaultValue={c?.address} /></Field>
        <Field label="Code postal"><Input name="postalCode" defaultValue={c?.postalCode} /></Field>
        <Field label="Ville"><Input name="city" defaultValue={c?.city} /></Field>
        <Field label="Site web existant" className="sm:col-span-2"><Input name="website" defaultValue={c?.website} placeholder="https://" /></Field>
      </div>
      <div>
        <div className="label">Réseaux sociaux</div>
        <div className="grid gap-3 sm:grid-cols-2">
          {["instagram", "facebook", "tiktok", "linkedin", "google"].map((k) => (
            <Input key={k} name={`social_${k}`} defaultValue={so[k] ?? ""} placeholder={`${k === "google" ? "Fiche Google" : k.charAt(0).toUpperCase() + k.slice(1)} — https://`} />
          ))}
        </div>
      </div>
      <Field label="Logo" hint="PNG, JPG, SVG ou WebP — 12 Mo max"><Input name="logo" type="file" accept="image/*" className="py-1.5" /></Field>
      <Field label="Notes internes"><Textarea name="notes" rows={3} defaultValue={c?.notes} /></Field>
    </div>
  );
}
