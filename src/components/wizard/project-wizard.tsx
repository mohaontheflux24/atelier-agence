"use client";
import { useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Box, ArrowLeft, ArrowRight, Check, ImagePlus, Loader2, Search, Sparkles, Wand2, LayoutTemplate, Clock, UserPlus, X, Link2, Film, UtensilsCrossed, Hammer } from "lucide-react";
import { MODELS_3D, MODEL_3D_LABELS, type Model3d } from "@/lib/site/product3d";
import { cn } from "@/lib/utils";
import { SECTORS, SITE_TYPES } from "@/lib/constants";
import { FEATURE_CHOICES, parseHoursText, parseServicesText } from "@/lib/brief";
import { buildProjectLines, computeTotals } from "@/lib/pricing";
import { parseEuros } from "@/lib/money";
import type { OptionDTO, PackDTO } from "@/lib/dto";
import { PackCards } from "@/components/commercial/pack-cards";
import { OptionPicker, type Selection } from "@/components/commercial/option-picker";
import { PriceSummary } from "@/components/commercial/price-summary";
import { useToast } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { createProject } from "@/app/actions/projects";
import { generateSite } from "@/app/actions/site";
import { createIntakeForm } from "@/app/actions/intake";

type ClientLite = { id: string; company: string; contact: string; sector: string; city: string; phone: string; email: string; address: string; postalCode: string };
type TemplateLite = { id: string; name: string; category: string };

const STEPS = ["Client", "Activité", "Type de site", "Informations", "Pack", "Options", "Prix", "Génération"];

export function ProjectWizard({ clients, packs, options, templates, vatRate, aiConfigured, initialClientId }: {
  clients: ClientLite[]; packs: PackDTO[]; options: OptionDTO[]; templates: TemplateLite[]; vatRate: number; aiConfigured: boolean; initialClientId?: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [step, setStep] = useState(0);
  const [pending, start] = useTransition();
  const [phase, setPhase] = useState("");

  // 1. client
  const initial = clients.find((c) => c.id === initialClientId);
  const [clientId, setClientId] = useState<string | null>(initial?.id ?? null);
  const [newClient, setNewClient] = useState<null | { company: string; firstName: string; lastName: string; phone: string; email: string; city: string }>(null);
  const [cq, setCq] = useState("");
  const client = clients.find((c) => c.id === clientId);
  // 2-3
  const [sector, setSector] = useState(initial?.sector ?? "");
  const [siteType, setSiteType] = useState("VITRINE_MULTI");
  // 4
  const [info, setInfo] = useState({
    name: "", description: "", targetAudience: "", strengths: "", services: "", pricesText: "", hours: "", phone: initial?.phone ?? "", whatsapp: "", email: initial?.email ?? "",
    address: initial?.address ?? "", city: initial?.city ?? "", postalCode: initial?.postalCode ?? "", zone: "", instagram: "", facebook: "", tiktok: "", google: "", style: "", colors: "", inspirations: "", menuText: "", instructions: "", bookingUrl: "",
  });
  const [features, setFeatures] = useState<string[]>([]);
  const [logo, setLogo] = useState<File | null>(null);
  const [photos, setPhotos] = useState<File[]>([]);
  const logoRef = useRef<HTMLInputElement>(null);
  const photoRef = useRef<HTMLInputElement>(null);
  // 5-7
  const defaultPack = packs.find((p) => p.highlighted) ?? packs[0];
  const [packId, setPackId] = useState<string | null>(defaultPack?.id ?? null);
  const [customPrice, setCustomPrice] = useState("");
  const [sel, setSel] = useState<Selection>({});
  const [discountType, setDiscountType] = useState<"NONE" | "PERCENT" | "AMOUNT">("NONE");
  const [discountInput, setDiscountInput] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [notes, setNotes] = useState("");
  // 8
  const [gen, setGen] = useState<"ai" | "local" | "template" | "none">(aiConfigured ? "ai" : "local");
  // Mode de saisie des infos : l'agence remplit elle-même, ou on envoie un formulaire au client.
  const [infoMode, setInfoMode] = useState<"manual" | "client">("manual");
  const [templateId, setTemplateId] = useState(templates[0]?.id ?? "");
  const [siteStyle, setSiteStyle] = useState<"classic" | "immersive" | "cinematic" | "3d" | "restaurant" | "renovation">("classic");
  const [model3d, setModel3d] = useState<Model3d | "">("");
  const [cineAmbiance, setCineAmbiance] = useState<"dark" | "light">("dark");

  const pack = packs.find((p) => p.id === packId) ?? null;
  const set = (k: keyof typeof info) => (e: { target: { value: string } }) => setInfo((s) => ({ ...s, [k]: e.target.value }));
  const discountValue = discountType === "PERCENT" ? Math.round(parseFloat(discountInput.replace(",", ".") || "0") * 100) : discountType === "AMOUNT" ? parseEuros(discountInput) ?? 0 : 0;

  const lines = useMemo(() => {
    const ls = buildProjectLines({
      pack: pack ? { name: pack.name, price: pack.price, isCustom: pack.isCustom } : null,
      customPackPrice: parseEuros(customPrice) ?? 0,
      options: Object.entries(sel).flatMap(([id, q]) => { const o = options.find((x) => x.id === id); return o ? [{ name: o.name, unitPrice: o.price, quantity: q, billing: o.billing }] : []; }),
    });
    const keys = [null, ...Object.keys(sel)];
    return ls.map((l, i) => ({ ...l, key: keys[i] ?? undefined }));
  }, [pack, sel, options, customPrice]);
  const totals = useMemo(() => computeTotals(lines, { type: discountType, value: discountValue }, vatRate), [lines, discountType, discountValue, vatRate]);

  const companyName = client?.company ?? newClient?.company ?? "";
  const canNext = [
    !!clientId || !!newClient?.company.trim(),
    !!sector.trim(),
    !!siteType,
    true,
    !!packId && (!pack?.isCustom || (parseEuros(customPrice) ?? -1) >= 0),
    true, true, true,
  ][step];

  function submit() {
    start(async () => {
      setPhase("Création du projet…");
      const payload = {
        clientId: clientId ?? undefined,
        newClient: clientId ? undefined : newClient ?? undefined,
        name: info.name.trim() || `Site ${companyName}`,
        sector,
        siteType,
        brief: {
          businessName: companyName, description: info.description, targetAudience: info.targetAudience, strengths: info.strengths,
          services: parseServicesText(info.services), pricesText: info.pricesText, hours: parseHoursText(info.hours), phone: info.phone, whatsapp: info.whatsapp,
          email: info.email, address: info.address, city: info.city, postalCode: info.postalCode, zone: info.zone,
          socials: Object.fromEntries((["instagram", "facebook", "tiktok", "google"] as const).map((k) => [k, info[k]]).filter(([, v]) => v)),
          style: info.style, colors: info.colors, inspirations: info.inspirations, features, menuText: info.menuText, instructions: info.instructions, bookingUrl: info.bookingUrl,
        },
        packId,
        customPackPrice: pack?.isCustom ? parseEuros(customPrice) ?? 0 : null,
        options: Object.entries(sel).map(([optionId, quantity]) => ({ optionId, quantity })),
        discountType, discountValue, dueDate: dueDate || undefined, notes,
      };
      const fdata = new FormData();
      fdata.set("payload", JSON.stringify(payload));
      if (logo) fdata.set("logo", logo);
      photos.forEach((p) => fdata.append("photos", p));
      const r = await createProject(fdata);
      if (!r.ok) { toast.error(r.message); setPhase(""); return; }
      const id = (r.data as { id: string }).id;
      if (infoMode === "client") {
        setPhase("Création du formulaire client…");
        const f = new FormData();
        f.set("sector", sector);
        f.set("days", "30");
        const ic = await createIntakeForm(id, f);
        if (ic.ok) toast.success("Projet créé — formulaire de collecte prêt à envoyer au client");
        else toast.error(`Projet créé, mais formulaire non généré : ${ic.message}`);
        router.push(`/projets/${id}?tab=collecte`);
        return;
      }
      if (gen === "none") { toast.success("Projet créé"); router.push(`/projets/${id}`); return; }
      setPhase(gen === "ai" ? "Génération du site par l'IA… (1 à 3 minutes)" : "Génération du site…");
      const styleArg = siteStyle === "cinematic" ? (cineAmbiance === "light" ? "cinematic-light" : "cinematic") : siteStyle === "3d" ? (cineAmbiance === "light" ? "3d-light" : "3d") : siteStyle;
      const g = await generateSite(id, gen, gen === "template" ? templateId : undefined, styleArg, model3d || undefined);
      if (!g.ok) { toast.error(`Projet créé, mais génération impossible : ${g.message}`); router.push(`/projets/${id}`); return; }
      toast.success(g.message ?? "Site généré");
      router.push(`/createur/${id}`);
    });
  }

  const filteredClients = clients.filter((c) => !cq || (c.company + c.contact + c.city).toLowerCase().includes(cq.toLowerCase())).slice(0, 30);

  return (
    <div className="grid gap-6 lg:grid-cols-[200px_1fr]">
      <ol className="hidden space-y-0.5 lg:block">
        {STEPS.map((s, i) => (
          <li key={s}>
            <button type="button" disabled={i > step && !canNext} onClick={() => i <= step && setStep(i)} className={cn("flex h-9 w-full items-center gap-3 rounded-lg px-2 text-left text-[13.5px] transition-colors", i === step ? "bg-white font-medium shadow-[0_0_0_1px_var(--color-line)]" : i < step ? "text-ink-2 hover:bg-hover" : "text-faint")}>
              <span className={cn("flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold", i < step ? "bg-accent text-white" : i === step ? "bg-ink text-white" : "border border-line text-faint")}>{i < step ? <Check className="h-3 w-3" strokeWidth={3} /> : i + 1}</span>
              {s}
            </button>
          </li>
        ))}
      </ol>

      <div className="min-w-0">
        <div className="mb-4 text-[12.5px] text-mute lg:hidden">Étape {step + 1}/{STEPS.length} — {STEPS[step]}</div>
        <div className={cn("grid gap-6", step >= 4 && "xl:grid-cols-[1fr_320px]")}>
          <div className="min-w-0 rounded-2xl border border-line bg-white p-5 sm:p-7">
            {step === 0 && (
              <Step title="Pour quel client ?" desc="Sélectionnez un client existant ou créez-en un nouveau.">
                {!newClient ? (
                  <>
                    <div className="relative mb-3">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
                      <input autoFocus value={cq} onChange={(e) => setCq(e.target.value)} placeholder="Rechercher un client…" className="field pl-9" />
                    </div>
                    <div className="max-h-[340px] divide-y divide-line-2 overflow-y-auto rounded-xl border border-line">
                      {filteredClients.map((c) => (
                        <button type="button" key={c.id} onClick={() => { setClientId(c.id); setSector((s) => s || c.sector); setInfo((i) => ({ ...i, phone: i.phone || c.phone, email: i.email || c.email, city: i.city || c.city, address: i.address || c.address, postalCode: i.postalCode || c.postalCode })); }} className={cn("flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-canvas", clientId === c.id && "bg-accent-soft/50")}>
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-canvas text-[12px] font-semibold">{c.company.charAt(0)}</span>
                          <span className="min-w-0 flex-1"><span className="block truncate text-[13.5px] font-medium">{c.company}</span><span className="block truncate text-[12px] text-mute">{[c.contact, c.sector, c.city].filter(Boolean).join(" · ")}</span></span>
                          {clientId === c.id && <Check className="h-4 w-4 text-accent" />}
                        </button>
                      ))}
                      {!filteredClients.length && <p className="px-4 py-6 text-center text-[13px] text-mute">Aucun client trouvé.</p>}
                    </div>
                    <Button className="mt-4" onClick={() => { setClientId(null); setNewClient({ company: cq, firstName: "", lastName: "", phone: "", email: "", city: "" }); }}><UserPlus className="h-4 w-4" />Nouveau client</Button>
                  </>
                ) : (
                  <div className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <L label="Entreprise *" className="sm:col-span-2"><input autoFocus className="field" value={newClient.company} onChange={(e) => setNewClient({ ...newClient, company: e.target.value })} /></L>
                      <L label="Prénom"><input className="field" value={newClient.firstName} onChange={(e) => setNewClient({ ...newClient, firstName: e.target.value })} /></L>
                      <L label="Nom"><input className="field" value={newClient.lastName} onChange={(e) => setNewClient({ ...newClient, lastName: e.target.value })} /></L>
                      <L label="Téléphone"><input className="field" value={newClient.phone} onChange={(e) => { setNewClient({ ...newClient, phone: e.target.value }); setInfo((i) => ({ ...i, phone: e.target.value })); }} /></L>
                      <L label="Email"><input className="field" type="email" value={newClient.email} onChange={(e) => { setNewClient({ ...newClient, email: e.target.value }); setInfo((i) => ({ ...i, email: e.target.value })); }} /></L>
                      <L label="Ville"><input className="field" value={newClient.city} onChange={(e) => { setNewClient({ ...newClient, city: e.target.value }); setInfo((i) => ({ ...i, city: e.target.value })); }} /></L>
                    </div>
                    <Button variant="ghost" onClick={() => setNewClient(null)}><ArrowLeft className="h-4 w-4" />Choisir un client existant</Button>
                  </div>
                )}
              </Step>
            )}

            {step === 1 && (
              <Step title="Quelle activité ?" desc="Choisissez un secteur ou saisissez n'importe quel métier : la génération s'adapte.">
                <div className="flex flex-wrap gap-2">
                  {SECTORS.map((s) => (
                    <button type="button" key={s.key} onClick={() => setSector(s.label)} className={cn("h-9 rounded-full border px-3.5 text-[13px] transition-colors", sector === s.label ? "border-ink bg-ink text-white" : "border-line bg-white hover:border-[#cfcec9]")}>{s.label}</button>
                  ))}
                </div>
                <L label="Ou métier personnalisé" className="mt-6"><input className="field" value={SECTORS.some((s) => s.label === sector) ? "" : sector} onChange={(e) => setSector(e.target.value)} placeholder="Ex : fleuriste, tatoueur, auto-école, food-truck, ostéopathe…" /></L>
              </Step>
            )}

            {step === 2 && (
              <Step title="Quel type de site ?">
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {SITE_TYPES.map((t) => (
                    <button type="button" key={t.key} onClick={() => { setSiteType(t.key); if (["ECOMMERCE", "CUSTOM"].includes(t.key)) { const c = packs.find((p) => p.isCustom); if (c) setPackId(c.id); } }} className={cn("rounded-xl border p-4 text-left transition-all", siteType === t.key ? "border-ink shadow-[0_0_0_1px_var(--color-ink)]" : "border-line hover:border-[#cfcec9]")}>
                      <div className="text-[13.5px] font-medium">{t.label}</div>
                      <div className="mt-0.5 text-[12.5px] text-mute">{t.hint}</div>
                    </button>
                  ))}
                </div>
              </Step>
            )}

            {step === 3 && (
              <Step title="Informations du projet" desc="Choisissez comment récupérer les informations : vous les saisissez, ou le client remplit un formulaire.">
                <div className="mb-6 grid gap-2.5 sm:grid-cols-2">
                  <Choice on={infoMode === "manual"} onClick={() => setInfoMode("manual")} icon={<Wand2 className="h-4 w-4" />} title="Je saisis les informations" desc="Vous remplissez vous-même les champs ci-dessous (vous pourrez compléter plus tard)." />
                  <Choice on={infoMode === "client"} onClick={() => setInfoMode("client")} icon={<Link2 className="h-4 w-4" />} title="Le client remplit un formulaire" desc="Un lien de collecte est créé : le client saisit ses infos, son logo et ses photos depuis son téléphone." />
                </div>
                {infoMode === "client" ? (
                  <div className="rounded-xl border border-line bg-canvas p-5 text-[13.5px] text-ink-2">
                    <p className="font-medium text-ink">Formulaire de collecte</p>
                    <p className="mt-1.5">À la création du projet, un lien de formulaire adapté au métier « {sector || "—"} » sera généré. Vous pourrez le copier et l&apos;envoyer au client. Dès qu&apos;il l&apos;aura rempli, ses informations (textes, logo, photos) arriveront automatiquement dans la fiche, et vous pourrez générer le site.</p>
                    <p className="mt-3 text-[12.5px] text-mute">La génération du site se fera plus tard, une fois les informations reçues. Vous pouvez quand même choisir le pack et les options aux étapes suivantes.</p>
                  </div>
                ) : (
                <div className="space-y-7">
                  <Group title="Activité">
                    <L label="Nom du projet"><input className="field" value={info.name} onChange={set("name")} placeholder={`Site ${companyName}`} /></L>
                    <L label="Description de l'activité"><textarea className="field" rows={4} value={info.description} onChange={set("description")} placeholder="Ce que fait l'entreprise, son histoire, ce qui la rend différente." /></L>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <L label="Clientèle visée"><textarea className="field" rows={2} value={info.targetAudience} onChange={set("targetAudience")} /></L>
                      <L label="Points forts (un par ligne)"><textarea className="field" rows={2} value={info.strengths} onChange={set("strengths")} /></L>
                    </div>
                  </Group>
                  <Group title="Services & tarifs">
                    <L label="Services" hint="Une ligne par service : nom | description | prix"><textarea className="field font-mono text-[12.5px]" rows={4} value={info.services} onChange={set("services")} placeholder={"Coupe homme | Shampooing inclus | 20 €\nTaille de barbe | | 12 €"} /></L>
                    {["RESTAURANT"].includes(siteType) || /resto|snack|food|burger|pizz|traiteur/i.test(sector) ? (
                      <L label="Menu" hint="# Catégorie, puis : plat | description | prix"><textarea className="field font-mono text-[12.5px]" rows={5} value={info.menuText} onChange={set("menuText")} placeholder={"# Entrées\nBurrata | tomates anciennes | 12 €"} /></L>
                    ) : null}
                    <L label="Remarque sur les tarifs"><input className="field" value={info.pricesText} onChange={set("pricesText")} placeholder="Ex : tarifs indicatifs, devis gratuit" /></L>
                  </Group>
                  <Group title="Coordonnées & horaires">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <L label="Téléphone"><input className="field" value={info.phone} onChange={set("phone")} /></L>
                      <L label="WhatsApp"><input className="field" value={info.whatsapp} onChange={set("whatsapp")} /></L>
                      <L label="Email"><input className="field" value={info.email} onChange={set("email")} /></L>
                      <L label="Adresse"><input className="field" value={info.address} onChange={set("address")} /></L>
                      <L label="Code postal"><input className="field" value={info.postalCode} onChange={set("postalCode")} /></L>
                      <L label="Ville"><input className="field" value={info.city} onChange={set("city")} /></L>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <L label="Horaires" hint="Un jour par ligne : Lundi : 9h – 19h"><textarea className="field" rows={4} value={info.hours} onChange={set("hours")} /></L>
                      <L label="Zone d'intervention" hint="Villes séparées par des virgules"><textarea className="field" rows={4} value={info.zone} onChange={set("zone")} /></L>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {(["instagram", "facebook", "tiktok", "google"] as const).map((k) => <input key={k} className="field" value={info[k]} onChange={set(k)} placeholder={`${k === "google" ? "Fiche Google" : k} — https://`} />)}
                    </div>
                  </Group>
                  <Group title="Logo & photos">
                    <div className="flex flex-wrap items-start gap-3">
                      <input ref={logoRef} type="file" accept="image/*" hidden onChange={(e) => setLogo(e.target.files?.[0] ?? null)} />
                      <input ref={photoRef} type="file" accept="image/*" multiple hidden onChange={(e) => setPhotos((p) => [...p, ...Array.from(e.target.files ?? [])].slice(0, 40))} />
                      <Button onClick={() => logoRef.current?.click()}><ImagePlus className="h-4 w-4" />{logo ? "Changer le logo" : "Logo"}</Button>
                      <Button onClick={() => photoRef.current?.click()}><ImagePlus className="h-4 w-4" />Ajouter des photos</Button>
                    </div>
                    {(logo || photos.length > 0) && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {logo && <Thumb file={logo} label="Logo" onRemove={() => setLogo(null)} />}
                        {photos.map((p, i) => <Thumb key={i} file={p} onRemove={() => setPhotos((x) => x.filter((_, j) => j !== i))} />)}
                      </div>
                    )}
                  </Group>
                  <Group title="Style & fonctionnalités">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <L label="Style souhaité"><input className="field" value={info.style} onChange={set("style")} placeholder="Moderne, haut de gamme, chaleureux…" /></L>
                      <L label="Couleurs"><input className="field" value={info.colors} onChange={set("colors")} placeholder="Noir et or, pas de rose…" /></L>
                    </div>
                    <L label="Inspirations"><textarea className="field" rows={2} value={info.inspirations} onChange={set("inspirations")} placeholder="Liens de sites appréciés" /></L>
                    <div>
                      <span className="label">Fonctionnalités</span>
                      <div className="flex flex-wrap gap-1.5">
                        {FEATURE_CHOICES.map((f) => (
                          <button type="button" key={f} onClick={() => setFeatures((x) => (x.includes(f) ? x.filter((y) => y !== f) : [...x, f]))} className={cn("h-8 rounded-full border px-3 text-[12.5px] transition-colors", features.includes(f) ? "border-accent bg-accent-soft text-accent" : "border-line hover:border-[#cfcec9]")}>{f}</button>
                        ))}
                      </div>
                    </div>
                    <L label="Lien de réservation existant (Planity, TheFork…)"><input className="field" value={info.bookingUrl} onChange={set("bookingUrl")} placeholder="https://" /></L>
                    <L label="Instructions pour la génération" hint="Consignes de direction artistique ou de contenu pour l'IA"><textarea className="field" rows={3} value={info.instructions} onChange={set("instructions")} /></L>
                  </Group>
                </div>
                )}
              </Step>
            )}

            {step === 4 && (
              <Step title="Choix du pack" desc="Business est le meilleur rapport qualité-prix pour la majorité des clients.">
                <div className="pt-3"><PackCards packs={packs} selected={packId} onSelect={setPackId} compact /></div>
                {packs.filter((p) => p.isCustom).map((p) => (
                  <div key={p.id} className={cn("mt-5 rounded-xl border p-4", packId === p.id ? "border-ink" : "border-line")}>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <button type="button" className="text-left" onClick={() => setPackId(p.id)}>
                        <div className="text-[14px] font-semibold">{p.name}</div>
                        <div className="text-[12.5px] text-mute">{p.audience}</div>
                      </button>
                      {packId === p.id ? (
                        <L label="Prix du projet sur mesure (HT)"><input className="field w-40" inputMode="decimal" value={customPrice} onChange={(e) => setCustomPrice(e.target.value)} placeholder="Ex : 1200" /></L>
                      ) : <Button size="sm" onClick={() => setPackId(p.id)}>Choisir</Button>}
                    </div>
                  </div>
                ))}
              </Step>
            )}

            {step === 5 && (
              <Step title="Options supplémentaires" desc="Ajoutez ou retirez une option en un clic, le total se met à jour instantanément.">
                <OptionPicker options={options} value={sel} onChange={setSel} />
              </Step>
            )}

            {step === 6 && (
              <Step title="Prix & délais">
                <div className="grid gap-4 sm:grid-cols-2">
                  <L label="Remise">
                    <div className="flex gap-2">
                      <select className="field w-36" value={discountType} onChange={(e) => setDiscountType(e.target.value as typeof discountType)}><option value="NONE">Aucune</option><option value="PERCENT">Pourcentage</option><option value="AMOUNT">Montant</option></select>
                      {discountType !== "NONE" && <input className="field" inputMode="decimal" value={discountInput} onChange={(e) => setDiscountInput(e.target.value)} placeholder={discountType === "PERCENT" ? "%" : "€"} />}
                    </div>
                  </L>
                  <L label="Date de livraison prévue" hint={pack ? `Par défaut : ${pack.deliveryDays} jours` : undefined}><input type="date" className="field" value={dueDate} onChange={(e) => setDueDate(e.target.value)} /></L>
                </div>
                <L label="Notes internes" className="mt-4"><textarea className="field" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} /></L>
                <p className="mt-4 text-[12.5px] text-mute">Le devis PDF pourra être généré depuis la fiche projet après création.</p>
              </Step>
            )}

            {step === 7 && infoMode === "client" && (
              <Step title="Dernière étape" desc="Vous avez choisi d'envoyer un formulaire au client.">
                <div className="rounded-xl border border-line bg-canvas p-5 text-[13.5px] text-ink-2">
                  <p className="font-medium text-ink">Le projet va être créé avec son formulaire de collecte.</p>
                  <p className="mt-1.5">Cliquez sur le bouton ci-dessous : vous arriverez sur la fiche du projet, onglet « Collecte client », où vous pourrez copier le lien et l&apos;envoyer au client. La génération du site se fera ensuite, une fois ses informations reçues.</p>
                </div>
              </Step>
            )}

            {step === 7 && infoMode === "manual" && (
              <Step title="Génération du site" desc="Le site est généré à partir du dossier client, du pack et des options. Vous le personnaliserez ensuite dans l'éditeur.">
                <div className="grid gap-2.5">
                  <Choice on={gen === "ai"} disabled={!aiConfigured} onClick={() => setGen("ai")} icon={<Sparkles className="h-4 w-4" />} title="Générer avec l'IA" desc={aiConfigured ? "Structure, textes, direction artistique et SEO conçus sur mesure pour ce métier." : "Indisponible : ANTHROPIC_API_KEY n'est pas configurée (Paramètres → Intégrations)."} />
                  <Choice on={gen === "local"} onClick={() => setGen("local")} icon={<Wand2 className="h-4 w-4" />} title="Générateur structuré (sans IA)" desc="Assemblage instantané selon la direction artistique du secteur et les données fournies. Textes plus génériques, à affiner." />
                  <Choice on={gen === "template"} onClick={() => setGen("template")} icon={<LayoutTemplate className="h-4 w-4" />} title="Partir d'un template" desc="Reprend le design et la structure d'un template, rempli avec les informations du client (via l'IA si configurée).">
                    {gen === "template" && <select className="field mt-3" value={templateId} onChange={(e) => setTemplateId(e.target.value)} onClick={(e) => e.stopPropagation()}>{templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>}
                  </Choice>
                  <Choice on={gen === "none"} onClick={() => setGen("none")} icon={<Clock className="h-4 w-4" />} title="Plus tard" desc="Créer le dossier maintenant (ex : en attendant le formulaire de collecte)." />
                </div>
                {(gen === "ai" || gen === "local") && (
                  <div className="mt-5 border-t border-line-2 pt-4">
                    <div className="mb-2 text-[13px] font-medium">Style du site</div>
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      <Choice on={siteStyle === "classic"} onClick={() => setSiteStyle("classic")} icon={<Wand2 className="h-4 w-4" />} title="Classique" desc="Sections nettes et lisibles, mise en page professionnelle habituelle." />
                      <Choice on={siteStyle === "immersive"} onClick={() => setSiteStyle("immersive")} icon={<Sparkles className="h-4 w-4" />} title="Immersif (au défilement)" desc="Effets premium : en descendant, les images restent fixes et zooment sur chaque point fort. À accompagner de belles photos." />
                      <Choice on={siteStyle === "cinematic"} onClick={() => setSiteStyle("cinematic")} icon={<Film className="h-4 w-4" />} title="Cinématique premium" desc="Hero plein écran, très grands titres, zoom au défilement. L'effet « site qui se vend cher ». Idéal avec de belles photos." />
                      <Choice on={siteStyle === "3d"} onClick={() => setSiteStyle("3d")} icon={<Box className="h-4 w-4" />} title="3D interactif" desc="Un produit en 3D qui s'ouvre au défilement : le visiteur choisit la finition, touche les détails et demande un devis.">
                        {siteStyle === "3d" && <select className="field mt-3" aria-label="Modèle 3D" value={model3d} onChange={(e) => setModel3d(e.target.value as Model3d | "")} onClick={(e) => e.stopPropagation()}><option value="">Modèle selon le métier</option>{MODELS_3D.map((m) => <option key={m} value={m}>{MODEL_3D_LABELS[m]}</option>)}</select>}
                      </Choice>
                      <Choice on={siteStyle === "restaurant"} onClick={() => setSiteStyle("restaurant")} icon={<UtensilsCrossed className="h-4 w-4" />} title="Restaurant immersif" desc="Un plat géant au centre qui tourne et change à chaque élément de la carte au défilement, avec bouton « Ajouter à la commande ». Thème sombre. Idéal avec de belles photos de plats." />
                      <Choice on={siteStyle === "renovation"} onClick={() => setSiteStyle("renovation")} icon={<Hammer className="h-4 w-4" />} title="Rénovation immersive" desc="Un grand visuel qui se transforme au défilement (avant → chantier → après), étapes à droite. Idéal rénovation, bâtiment, transformation. Remplissez les photos avec l'IA." />
                    </div>
                    {(siteStyle === "cinematic" || siteStyle === "3d") && (
                      <div className="mt-2.5">
                        <div className="mb-1.5 text-[12px] font-medium text-ink-2">Ambiance</div>
                        <div className="grid gap-2.5 sm:grid-cols-2">
                          <Choice on={cineAmbiance === "dark"} onClick={() => setCineAmbiance("dark")} icon={<Film className="h-4 w-4" />} title="Sombre" desc="Fond quasi noir, dramatique et haut de gamme." />
                          <Choice on={cineAmbiance === "light"} onClick={() => setCineAmbiance("light")} icon={<Sparkles className="h-4 w-4" />} title="Clair chic" desc="Fond crème lumineux, épuré et élégant." />
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </Step>
            )}

            <div className="mt-8 flex items-center justify-between border-t border-line-2 pt-5">
              <Button variant="ghost" disabled={step === 0 || pending} onClick={() => setStep((s) => s - 1)}><ArrowLeft className="h-4 w-4" />Retour</Button>
              {step < STEPS.length - 1 ? (
                <Button variant="primary" disabled={!canNext} onClick={() => setStep((s) => s + 1)}>Continuer<ArrowRight className="h-4 w-4" /></Button>
              ) : (
                <Button variant="accent" size="lg" disabled={pending} onClick={submit}>
                  {pending ? <><Loader2 className="h-4 w-4 animate-spin" />{phase}</> : infoMode === "client" ? <>Créer le projet et le formulaire<Link2 className="h-4 w-4" /></> : gen === "none" ? "Créer le projet" : <>Créer et générer le site<Sparkles className="h-4 w-4" /></>}
                </Button>
              )}
            </div>
          </div>

          {step >= 4 && (
            <aside className="h-fit rounded-2xl border border-line bg-white p-5 xl:sticky xl:top-6">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-[14px] font-semibold">Récapitulatif</h3>
                {companyName && <span className="truncate pl-3 text-[12px] text-mute">{companyName}</span>}
              </div>
              <PriceSummary lines={lines} totals={totals} vatRate={vatRate} onRemove={(k) => setSel((s) => { const n = { ...s }; delete n[k]; return n; })} />
              {pack && <p className="mt-3 text-[12px] text-mute">{pack.revisionsIncluded} modification(s) gratuite(s) incluse(s) après présentation.</p>}
            </aside>
          )}
        </div>
      </div>
    </div>
  );
}

function Step({ title, desc, children }: { title: string; desc?: string; children: React.ReactNode }) {
  return (
    <div className="animate-in">
      <h2 className="text-[19px] font-semibold tracking-[-0.02em]">{title}</h2>
      {desc && <p className="mt-1 text-[13.5px] text-mute">{desc}</p>}
      <div className="mt-6">{children}</div>
    </div>
  );
}
function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return <fieldset className="space-y-4"><legend className="mb-3 text-[12px] font-semibold uppercase tracking-[0.08em] text-faint">{title}</legend>{children}</fieldset>;
}
function L({ label, hint, children, className }: { label: string; hint?: string; children: React.ReactNode; className?: string }) {
  return <label className={cn("block", className)}><span className="label">{label}</span>{children}{hint && <span className="hint block">{hint}</span>}</label>;
}
function Choice({ on, onClick, icon, title, desc, disabled, children }: { on: boolean; onClick: () => void; icon: React.ReactNode; title: string; desc: string; disabled?: boolean; children?: React.ReactNode }) {
  return (
    <div role="button" tabIndex={0} aria-disabled={disabled} onClick={() => !disabled && onClick()} className={cn("flex gap-3.5 rounded-xl border p-4 text-left transition-all", disabled ? "cursor-not-allowed opacity-55" : "cursor-pointer", on ? "border-ink shadow-[0_0_0_1px_var(--color-ink)]" : "border-line hover:border-[#cfcec9]")}>
      <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg", on ? "bg-ink text-white" : "bg-canvas text-ink-2")}>{icon}</span>
      <span className="min-w-0 flex-1"><span className="block text-[14px] font-medium">{title}</span><span className="mt-0.5 block text-[12.5px] text-mute">{desc}</span>{children}</span>
    </div>
  );
}
function Thumb({ file, label, onRemove }: { file: File; label?: string; onRemove: () => void }) {
  const [url] = useState(() => URL.createObjectURL(file));
  return (
    <div className="group relative h-16 w-16 overflow-hidden rounded-lg border border-line bg-canvas">
      <img src={url} alt="" className="h-full w-full object-cover" />
      {label && <span className="absolute inset-x-0 bottom-0 bg-black/55 text-center text-[10px] text-white">{label}</span>}
      <button type="button" onClick={onRemove} className="absolute right-0.5 top-0.5 rounded-full bg-white/90 p-0.5 opacity-0 group-hover:opacity-100" aria-label="Retirer"><X className="h-3 w-3" /></button>
    </div>
  );
}
