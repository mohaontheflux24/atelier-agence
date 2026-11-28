import { db } from "@/lib/db";
import { Comparator } from "@/components/commercial/comparator";
import { optionDTO, packDTO } from "@/lib/dto";
import { comparisonMatrix, getSettings } from "@/lib/queries";

/** Page PUBLIQUE à partager aux prospects : uniquement l'offre commerciale, aucun outil interne. */
export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const s = await getSettings();
  return { title: `Nos offres — ${s.agencyName}`, robots: { index: false } };
}

export default async function OffersPage() {
  const [packs, options, s] = await Promise.all([
    db.pack.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }),
    db.option.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }),
    getSettings(),
  ]);
  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-16">
      <header className="mb-12 text-center">
        <p className="text-[12.5px] font-medium uppercase tracking-[0.14em] text-accent">{s.agencyName}</p>
        <h1 className="mx-auto mt-3 max-w-2xl text-[30px] font-semibold leading-tight tracking-[-0.03em] sm:text-[40px]">Un site professionnel, sans vous en occuper.</h1>
        <p className="mx-auto mt-3 max-w-xl text-[15px] text-ink-2">Vous nous donnez vos informations, nous créons votre site de A à Z. Prix clairs, paiement unique.</p>
      </header>
      <Comparator packs={packs.map(packDTO)} options={options.map(optionDTO)} matrix={comparisonMatrix(s)} />
      <footer className="mt-16 border-t border-line pt-6 text-center text-[12.5px] text-mute">
        {[s.agencyName, s.phone, s.email].filter(Boolean).join(" · ")}
        {s.vatRate === 0 && s.vatMention && <div className="mt-1">Prix nets — {s.vatMention}</div>}
      </footer>
    </main>
  );
}
