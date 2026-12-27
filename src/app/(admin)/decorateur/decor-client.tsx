"use client";
import { useRef, useState, useTransition } from "react";
import { Sofa, ImagePlus, X, Sparkles, Loader2, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/feedback";
import { proposeDecor, type DecorResult } from "@/app/actions/decor";

type Img = { id: string; url: string; data: string; mediaType: string };

const MAX = 4;

/** Réduit une image côté navigateur (max 1600px, JPEG) pour un envoi léger. */
async function downscale(file: File): Promise<{ data: string; mediaType: string; url: string }> {
  const bitmap = await createImageBitmap(file);
  const max = 1600;
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close?.();
  const url = canvas.toDataURL("image/jpeg", 0.82);
  return { url, data: url.split(",")[1] || "", mediaType: "image/jpeg" };
}

export function DecorClient({ aiReady }: { aiReady: boolean }) {
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [images, setImages] = useState<Img[]>([]);
  const [roomType, setRoomType] = useState("");
  const [budget, setBudget] = useState("");
  const [style, setStyle] = useState("");
  const [notes, setNotes] = useState("");
  const [result, setResult] = useState<DecorResult | null>(null);
  const [pending, start] = useTransition();

  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    const room = MAX - images.length;
    const list = Array.from(files).slice(0, room);
    if (!list.length) { toast.error(`Maximum ${MAX} photos.`); return; }
    const next: Img[] = [];
    for (const f of list) {
      if (!f.type.startsWith("image/")) continue;
      try {
        const d = await downscale(f);
        next.push({ id: `${Date.now()}_${Math.random().toString(36).slice(2)}`, ...d });
      } catch { toast.error("Impossible de lire une des images."); }
    }
    setImages((s) => [...s, ...next].slice(0, MAX));
    if (fileRef.current) fileRef.current.value = "";
  }

  function run() {
    if (!images.length) { toast.error("Ajoutez au moins une photo."); return; }
    start(async () => {
      const r = await proposeDecor({
        images: images.map((i) => ({ data: i.data, mediaType: i.mediaType })),
        roomType, budget, style, notes,
      });
      if (!r.ok) { toast.error(r.message); return; }
      setResult(r.data!);
      toast.success("Idées générées");
    });
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[360px_1fr]">
      {/* Colonne gauche : saisie */}
      <div className="space-y-4">
        <div className="rounded-xl border border-line bg-panel p-4">
          <div className="mb-2 text-[13px] font-medium">Photos de la pièce</div>
          <div className="grid grid-cols-2 gap-2">
            {images.map((im) => (
              <div key={im.id} className="group relative aspect-[4/3] overflow-hidden rounded-lg border border-line">                <img src={im.url} alt="" className="h-full w-full object-cover" />
                <button onClick={() => setImages((s) => s.filter((x) => x.id !== im.id))} className="absolute right-1 top-1 rounded-md bg-black/55 p-1 text-white opacity-0 transition group-hover:opacity-100" aria-label="Retirer"><X className="h-3.5 w-3.5" /></button>
              </div>
            ))}
            {images.length < MAX && (
              <button onClick={() => fileRef.current?.click()} className="flex aspect-[4/3] flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-line text-mute hover:border-[#c9c8c3] hover:text-ink-2">
                <ImagePlus className="h-5 w-5" />
                <span className="text-[11.5px]">Ajouter</span>
              </button>
            )}
          </div>
          <input ref={fileRef} type="file" accept="image/*" multiple capture="environment" className="hidden" onChange={(e) => onFiles(e.target.files)} />
          <p className="mt-2 text-[11.5px] text-mute">Jusqu’à {MAX} photos d’une même pièce. Elles sont réduites automatiquement et ne sont pas stockées.</p>
        </div>

        <div className="rounded-xl border border-line bg-panel p-4 space-y-3">
          <div className="text-[13px] font-medium">Contexte (facultatif)</div>
          <L label="Type de pièce"><input className="field" value={roomType} onChange={(e) => setRoomType(e.target.value)} placeholder="Salon, chambre, cuisine…" /></L>
          <L label="Budget visé"><input className="field" value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="ex : 2 000 €" /></L>
          <L label="Style souhaité"><input className="field" value={style} onChange={(e) => setStyle(e.target.value)} placeholder="Moderne, chaleureux, bord de mer…" /></L>
          <L label="Précisions"><textarea className="field min-h-[72px]" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Contraintes, goûts, éléments à garder…" /></L>
        </div>

        <Button variant="accent" size="lg" className="w-full" onClick={run} disabled={pending || !aiReady || !images.length}>
          {pending ? <><Loader2 className="h-4 w-4 animate-spin" /> Analyse en cours…</> : <><Sparkles className="h-4 w-4" /> Proposer des idées</>}
        </Button>
        {!aiReady && <p className="text-[12px] text-danger">IA non configurée : ajoutez ANTHROPIC_API_KEY dans les paramètres.</p>}
      </div>

      {/* Colonne droite : résultats */}
      <div className="min-w-0">
        {!result && (
          <div className="flex h-full min-h-[340px] flex-col items-center justify-center rounded-xl border border-dashed border-line bg-panel/50 p-8 text-center">
            <Sofa className="h-8 w-8 text-mute" />
            <p className="mt-3 max-w-sm text-[13.5px] text-ink-2">Déposez des photos d’une pièce, puis lancez l’analyse : l’IA observe la pièce et propose <strong>3 concepts de rénovation</strong> (ambiance, palette, matériaux, changements concrets, budget).</p>
          </div>
        )}
        {result && (
          <div className="space-y-5">
            <div className="rounded-xl border border-line bg-panel p-4">
              <div className="text-[11px] font-medium uppercase tracking-[0.08em] text-faint">Pièce analysée · {result.ideas.roomType}</div>
              {result.ideas.current && <p className="mt-1.5 text-[13.5px] text-ink-2">{result.ideas.current}</p>}
            </div>
            {result.ideas.concepts.map((c, i) => (
              <div key={i} className="overflow-hidden rounded-xl border border-line bg-panel">
                <div className="flex items-start justify-between gap-3 border-b border-line p-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="flex h-6 w-6 items-center justify-center rounded-md bg-ink text-[12px] font-bold text-white">{i + 1}</span>
                      <h3 className="text-[15px] font-semibold">{c.name}</h3>
                    </div>
                    {c.summary && <p className="mt-1.5 text-[13px] text-ink-2">{c.summary}</p>}
                  </div>
                  {c.budget && <span className="shrink-0 rounded-full border border-line bg-white px-2.5 py-1 text-[12px] font-medium">{c.budget}</span>}
                </div>
                <div className="grid gap-4 p-4 sm:grid-cols-2">
                  {c.palette.length > 0 && (
                    <div>
                      <div className="mb-1.5 text-[11.5px] font-medium uppercase tracking-[0.06em] text-faint">Palette</div>
                      <div className="flex flex-wrap gap-2">
                        {c.palette.map((p, k) => (
                          <div key={k} className="flex items-center gap-1.5">
                            <span className="h-6 w-6 rounded-md border border-line" style={{ background: p.hex }} />
                            <span className="text-[11.5px] text-ink-2">{p.name || p.hex}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {c.materials.length > 0 && (
                    <div>
                      <div className="mb-1.5 text-[11.5px] font-medium uppercase tracking-[0.06em] text-faint">Matériaux</div>
                      <div className="flex flex-wrap gap-1.5">
                        {c.materials.map((m, k) => <span key={k} className="rounded-full bg-[#ecebe7] px-2 py-0.5 text-[11.5px] text-ink-2">{m}</span>)}
                      </div>
                    </div>
                  )}
                  {c.keyChanges.length > 0 && (
                    <div className="sm:col-span-2">
                      <div className="mb-1.5 text-[11.5px] font-medium uppercase tracking-[0.06em] text-faint">Changements clés</div>
                      <ul className="space-y-1">
                        {c.keyChanges.map((k, idx) => <li key={idx} className="flex gap-2 text-[13px] text-ink-2"><span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-accent" />{k}</li>)}
                      </ul>
                    </div>
                  )}
                  {c.furniture.length > 0 && (
                    <div className="sm:col-span-2">
                      <div className="mb-1.5 text-[11.5px] font-medium uppercase tracking-[0.06em] text-faint">Mobilier & déco</div>
                      <div className="flex flex-wrap gap-1.5">
                        {c.furniture.map((m, k) => <span key={k} className="rounded-full border border-line bg-white px-2 py-0.5 text-[11.5px] text-ink-2">{m}</span>)}
                      </div>
                    </div>
                  )}
                  {result.moodboards[i]?.length > 0 && (
                    <div className="sm:col-span-2">
                      <div className="mb-1.5 text-[11.5px] font-medium uppercase tracking-[0.06em] text-faint">Inspiration</div>
                      <div className="grid grid-cols-4 gap-2">
                        {result.moodboards[i].map((p, k) => (                          <img key={k} src={p.preview} alt="" title={`Photo : ${p.credit} (Pexels)`} className="aspect-square w-full rounded-lg border border-line object-cover" loading="lazy" />
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}
            {!result.stock && (
              <p className="flex items-start gap-2 rounded-lg border border-line bg-panel p-3 text-[12px] text-mute">
                <Info className="mt-px h-3.5 w-3.5 shrink-0" />
                Pour afficher des photos d’inspiration à côté de chaque concept, ajoutez une clé Pexels gratuite (PEXELS_API_KEY) dans les paramètres.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function L({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[12px] font-medium text-ink-2">{label}</span>
      {children}
    </label>
  );
}
