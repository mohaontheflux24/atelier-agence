"use client";
import { useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  ScanLine, Boxes, ClipboardList, History, Camera, ArrowDownToLine, ArrowUpFromLine, Search, Plus, Minus, Pencil, Upload, Download,
  Undo2, AlertTriangle, PackageX, LogOut, X, Loader2, Trash2, MapPin, CheckCircle2, Truck, PackageCheck,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useConfirm, useToast } from "@/components/ui/feedback";
import { CameraScanner } from "./camera-scanner";
import { matches, toCsv } from "@/lib/stock/core";
import {
  scanCode, moveItem, undoMovement, saveItem, deleteItem, importItems, createOrder, setOrderStatus, loadShopData, logoutShop,
  type StockItemDTO, type StockMovementDTO, type StockOrderDTO,
} from "@/app/actions/stock-shop";

type Tab = "scan" | "stock" | "orders" | "history";
type Mode = "IN" | "OUT" | "FIND";
type LastScan =
  | { kind: "moved"; mode: "IN" | "OUT"; item: StockItemDTO; qty: number; movementId: string; undone?: boolean }
  | { kind: "found"; item: StockItemDTO }
  | { kind: "unknown"; code: string; mode: Mode };

const euros = (c: number) => (c / 100).toLocaleString("fr-BE", { style: "currency", currency: "EUR" });
const when = (iso: string) => new Date(iso).toLocaleString("fr-BE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const isLow = (i: StockItemDTO) => i.minQuantity > 0 && i.quantity <= i.minQuantity;
const looksLikeBarcode = (c: string) => /^\d{8,14}$/.test(c);

export function ShopApp({ token, shopName, initial }: { token: string; shopName: string; initial: { items: StockItemDTO[]; orders: StockOrderDTO[]; movements: StockMovementDTO[] } }) {
  const [tab, setTab] = useState<Tab>("scan");
  const [items, setItems] = useState(initial.items);
  const [orders, setOrders] = useState(initial.orders);
  const [movements, setMovements] = useState(initial.movements);
  const [editing, setEditing] = useState<Partial<StockItemDTO> | null>(null);
  const [ordering, setOrdering] = useState<Partial<StockOrderDTO> | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const toast = useToast();
  const router = useRouter();

  const upsert = (it: StockItemDTO) => setItems((xs) => (xs.some((x) => x.id === it.id) ? xs.map((x) => (x.id === it.id ? it : x)) : [...xs, it].sort((a, b) => a.name.localeCompare(b.name))));
  const refresh = async () => {
    try { const d = await loadShopData(token); setItems(d.items); setOrders(d.orders); setMovements(d.movements); }
    catch { toast.error("Session expirée : entrez à nouveau le code."); router.refresh(); }
  };

  const low = items.filter(isLow);
  const openOrders = orders.filter((o) => o.status === "TODO" || o.status === "ORDERED" || o.status === "RECEIVED");

  const TABS: { k: Tab; label: string; icon: typeof ScanLine; badge?: number }[] = [
    { k: "scan", label: "Scanner", icon: ScanLine },
    { k: "stock", label: "Stock", icon: Boxes, badge: low.length || undefined },
    { k: "orders", label: "À commander", icon: ClipboardList, badge: openOrders.length + low.length || undefined },
    { k: "history", label: "Historique", icon: History },
  ];

  return (
    <div className="min-h-screen bg-canvas">
      <header className="sticky top-0 z-30 border-b border-line bg-white">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2.5">
          <div className="min-w-0 flex-1">
            <p className="truncate text-[16px] font-semibold">{shopName}</p>
            <p className="text-[12px] text-mute">{items.length} pièce{items.length > 1 ? "s" : ""} · {items.reduce((a, i) => a + i.quantity, 0)} en stock</p>
          </div>
          <button onClick={async () => { await logoutShop(); router.refresh(); }} className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-[13px] text-mute hover:bg-hover hover:text-ink"><LogOut className="h-4 w-4" /><span className="hidden sm:inline">Déconnexion</span></button>
        </div>
        <nav className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-3">
          {TABS.map(({ k, label, icon: I, badge }) => (
            <button key={k} onClick={() => setTab(k)} className={cn("relative inline-flex shrink-0 items-center gap-2 border-b-2 px-3 py-2.5 text-[14px] font-medium", tab === k ? "border-ink text-ink" : "border-transparent text-mute hover:text-ink")}>
              <I className="h-4 w-4" />{label}
              {badge ? <span className="rounded-full bg-danger px-1.5 text-[11px] font-semibold leading-[18px] text-white">{badge}</span> : null}
            </button>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-5">
        {tab === "scan" && <ScanPanel token={token} items={items} onItem={upsert} onMoved={refresh} onCreate={(p) => setEditing(p)} onOrder={(p) => setOrdering(p)} />}
        {tab === "stock" && <StockPanel token={token} items={items} onItem={upsert} onEdit={(i) => setEditing(i)} onImport={() => setImportOpen(true)} onOrder={(p) => setOrdering(p)} onMoved={refresh} />}
        {tab === "orders" && <OrdersPanel token={token} orders={openOrders} low={low} onChanged={refresh} onNew={(p) => setOrdering(p)} />}
        {tab === "history" && <HistoryPanel token={token} movements={movements} onChanged={refresh} />}
      </main>

      {editing && <ItemDialog token={token} initial={editing} onClose={() => setEditing(null)} onSaved={(it) => { upsert(it); setEditing(null); refresh(); }} onDeleted={(id) => { setItems((xs) => xs.filter((x) => x.id !== id)); setEditing(null); }} />}
      {ordering && <OrderDialog token={token} initial={ordering} onClose={() => setOrdering(null)} onSaved={(o) => { setOrders((xs) => [o, ...xs]); setOrdering(null); }} />}
      {importOpen && <ImportDialog token={token} onClose={() => setImportOpen(false)} onDone={() => { setImportOpen(false); refresh(); }} />}
    </div>
  );
}

/* ═════════════ Scanner ═════════════ */

function ScanPanel({ token, items, onItem, onMoved, onCreate, onOrder }: {
  token: string; items: StockItemDTO[]; onItem: (i: StockItemDTO) => void; onMoved: () => void;
  onCreate: (p: Partial<StockItemDTO>) => void; onOrder: (p: Partial<StockOrderDTO>) => void;
}) {
  const [mode, setMode] = useState<Mode>("OUT");
  const [qty, setQty] = useState(1);
  const [code, setCode] = useState("");
  const [last, setLast] = useState<LastScan | null>(null);
  const [camera, setCamera] = useState(false);
  const [pending, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const busy = useRef(false);

  // La douchette tape le code puis « Entrée » : le champ garde le focus pour enchaîner les scans.
  useEffect(() => { if (!camera) input.current?.focus(); }, [camera, mode, last]);
  // Si le focus est ailleurs (clic sur un bouton), la frappe de la douchette revient quand même dans le champ.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement as HTMLElement | null;
      if (camera || e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1) return;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable)) return;
      if (document.querySelector('[role="dialog"]')) return;
      input.current?.focus();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [camera]);

  const run = (raw: string) => {
    const c = raw.trim();
    if (!c || busy.current) return;
    busy.current = true;
    setCode("");
    start(async () => {
      const r = await scanCode(token, c, mode, qty);
      busy.current = false;
      if (!r.ok) { toast.error(r.message); return; }
      const d = r.data!;
      if (!d.found) { setLast({ kind: "unknown", code: d.code, mode }); return; }
      onItem(d.item!);
      if (mode === "FIND") setLast({ kind: "found", item: d.item! });
      else { setLast({ kind: "moved", mode, item: d.item!, qty, movementId: d.movementId! }); setQty(1); onMoved(); }
    });
  };

  const suggestions = mode === "FIND" && code.trim().length >= 2 ? items.filter((i) => matches(i, code)).slice(0, 8) : [];

  const MODES: { k: Mode; label: string; hint: string; icon: typeof ScanLine; on: string }[] = [
    { k: "OUT", label: "Sortie", hint: "vente / pièce qui part", icon: ArrowUpFromLine, on: "bg-danger text-white border-danger" },
    { k: "IN", label: "Entrée", hint: "livraison / retour", icon: ArrowDownToLine, on: "bg-success text-white border-success" },
    { k: "FIND", label: "Chercher", hint: "a-t-on la pièce ?", icon: Search, on: "bg-ink text-white border-ink" },
  ];

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_380px]">
      <section className="rounded-xl border border-line bg-white p-4 sm:p-5">
        <div className="grid grid-cols-3 gap-2">
          {MODES.map(({ k, label, hint, icon: I, on }) => (
            <button key={k} onClick={() => { setMode(k); setLast(null); }} className={cn("flex flex-col items-center gap-0.5 rounded-xl border-2 px-2 py-3 text-center transition-colors", mode === k ? on : "border-line bg-white text-ink hover:bg-hover")}>
              <I className="h-6 w-6" /><span className="text-[15px] font-semibold">{label}</span><span className={cn("text-[11.5px]", mode === k ? "opacity-85" : "text-mute")}>{hint}</span>
            </button>
          ))}
        </div>

        <form onSubmit={(e) => { e.preventDefault(); run(code); }} className="mt-4">
          <label className="label" htmlFor="scan">{mode === "FIND" ? "Référence, code-barres ou nom de la pièce" : "Scannez le code-barres (ou tapez la référence puis Entrée)"}</label>
          <div className="flex gap-2">
            <input id="scan" ref={input} value={code} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); run(code); } }} autoComplete="off" autoCorrect="off" spellCheck={false} inputMode="text" placeholder={mode === "FIND" ? "ex. 0986494527, plaquettes Clio…" : "Scanner ici…"} className="field h-14 flex-1 text-[20px] font-medium tracking-wide" />
            <button type="button" onClick={() => setCamera(true)} title="Scanner avec la caméra" className="inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-[10px] border border-line bg-white hover:bg-hover sm:w-auto sm:px-4"><Camera className="h-5 w-5" /><span className="ml-2 hidden text-[14px] font-medium sm:inline">Caméra</span></button>
          </div>
          <button type="submit" hidden aria-hidden tabIndex={-1} />
          {mode !== "FIND" && (
            <div className="mt-3 flex items-center gap-3">
              <span className="text-[13.5px] text-ink-2">Quantité</span>
              <div className="inline-flex items-center rounded-[10px] border border-line bg-white">
                <button type="button" onClick={() => setQty((q) => Math.max(1, q - 1))} className="h-10 w-10 text-[18px] hover:bg-hover" aria-label="Moins"><Minus className="mx-auto h-4 w-4" /></button>
                <input value={qty} onChange={(e) => setQty(Math.max(1, Math.min(9999, parseInt(e.target.value, 10) || 1)))} inputMode="numeric" className="h-10 w-14 border-x border-line text-center text-[16px] font-semibold outline-none" aria-label="Quantité" />
                <button type="button" onClick={() => setQty((q) => Math.min(9999, q + 1))} className="h-10 w-10 hover:bg-hover" aria-label="Plus"><Plus className="mx-auto h-4 w-4" /></button>
              </div>
              <span className="text-[12px] text-mute">revient à 1 après chaque scan</span>
            </div>
          )}
        </form>

        {suggestions.length > 0 && (
          <ul className="mt-3 divide-y divide-line-2 overflow-hidden rounded-xl border border-line">
            {suggestions.map((i) => (
              <li key={i.id}><button onClick={() => { setLast({ kind: "found", item: i }); setCode(""); }} className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-hover">
                <span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-medium">{i.name}</span><span className="block truncate text-[12px] text-mute">{[i.reference, i.brand, i.location && `📍 ${i.location}`].filter(Boolean).join(" · ")}</span></span>
                <QtyPill item={i} />
              </button></li>
            ))}
          </ul>
        )}

        <div className="mt-4 min-h-[120px]">
          {pending && <p className="flex items-center gap-2 text-[14px] text-mute"><Loader2 className="h-4 w-4 animate-spin" />Recherche…</p>}
          {!pending && last && <ScanResult token={token} last={last} setLast={setLast} onItem={onItem} onMoved={onMoved} onCreate={onCreate} onOrder={onOrder} />}
          {!pending && !last && (
            <div className="rounded-xl border border-dashed border-line p-5 text-[13.5px] text-mute">
              <p className="font-medium text-ink-2">Comment ça marche</p>
              <ul className="mt-1.5 list-disc space-y-1 pl-5">
                <li><b>Sortie</b> : une pièce vendue ou montée → scannez-la, le stock baisse.</li>
                <li><b>Entrée</b> : une livraison arrive → scannez chaque pièce, le stock monte.</li>
                <li><b>Chercher</b> : un client demande une pièce → tapez la référence pour voir si vous l&apos;avez et où elle est rangée.</li>
              </ul>
              <p className="mt-2">Douchette USB : branchez-la et scannez, rien à régler. Sans douchette : bouton <b>Caméra</b>.</p>
            </div>
          )}
        </div>
      </section>

      <aside className="space-y-3">
        <RecentMoves items={items} />
      </aside>

      {camera && <CameraScanner onCode={(c) => { run(c); if (mode === "FIND") setCamera(false); }} onClose={() => setCamera(false)} />}
    </div>
  );
}

function ScanResult({ token, last, setLast, onItem, onMoved, onCreate, onOrder }: {
  token: string; last: LastScan; setLast: (l: LastScan | null) => void; onItem: (i: StockItemDTO) => void; onMoved: () => void;
  onCreate: (p: Partial<StockItemDTO>) => void; onOrder: (p: Partial<StockOrderDTO>) => void;
}) {
  const [pending, start] = useTransition();
  const toast = useToast();
  if (last.kind === "unknown") {
    const prefill = looksLikeBarcode(last.code) ? { barcode: last.code } : { reference: last.code };
    return (
      <div className="rounded-xl border-2 border-warn bg-warn-soft p-4">
        <p className="flex items-center gap-2 text-[16px] font-semibold text-warn"><PackageX className="h-5 w-5" />Pièce inconnue : {last.code}</p>
        <p className="mt-1 text-[13.5px] text-ink-2">{last.mode === "FIND" ? "Aucune pièce ne correspond dans le stock." : "Ce code n'est encore lié à aucune fiche. Créez la fiche une fois : les prochains scans seront automatiques."}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button onClick={() => onCreate({ ...prefill, quantity: last.mode === "IN" ? 1 : 0 })} className="inline-flex h-10 items-center gap-1.5 rounded-[9px] bg-ink px-3.5 text-[14px] font-medium text-white"><Plus className="h-4 w-4" />Créer la fiche</button>
          <button onClick={() => onOrder({ reference: prefill.reference ?? "", name: "" })} className="inline-flex h-10 items-center gap-1.5 rounded-[9px] border border-line bg-white px-3.5 text-[14px] font-medium"><ClipboardList className="h-4 w-4" />À commander pour un client</button>
        </div>
      </div>
    );
  }
  const it = last.item;
  if (last.kind === "found") {
    const out = it.quantity <= 0;
    return (
      <div className={cn("rounded-xl border-2 p-4", out ? "border-danger bg-danger-soft" : "border-success bg-success-soft")}>
        <ItemHeadline item={it} />
        <p className={cn("mt-2 text-[22px] font-bold", out ? "text-danger" : "text-success")}>{out ? "Rupture : 0 en stock" : `${it.quantity} en stock`}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {!out && <button disabled={pending} onClick={() => start(async () => { const r = await moveItem(token, it.id, "OUT", 1); if (r.ok) { onItem(r.data!.item); setLast({ kind: "moved", mode: "OUT", item: r.data!.item, qty: 1, movementId: r.data!.movementId }); onMoved(); } else toast.error(r.message); })} className="inline-flex h-10 items-center gap-1.5 rounded-[9px] bg-danger px-3.5 text-[14px] font-medium text-white disabled:opacity-50"><ArrowUpFromLine className="h-4 w-4" />Sortir 1 pièce</button>}
          <button onClick={() => onOrder({ itemId: it.id, reference: it.reference, name: it.name })} className="inline-flex h-10 items-center gap-1.5 rounded-[9px] border border-line bg-white px-3.5 text-[14px] font-medium"><ClipboardList className="h-4 w-4" />À commander pour un client</button>
        </div>
      </div>
    );
  }
  const isOut = last.mode === "OUT";
  return (
    <div className={cn("rounded-xl border-2 p-4", last.undone ? "border-line bg-white opacity-70" : isOut ? "border-danger bg-danger-soft" : "border-success bg-success-soft")}>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className={cn("text-[13px] font-semibold uppercase tracking-wide", isOut ? "text-danger" : "text-success")}>{last.undone ? "Annulé" : isOut ? `Sortie −${last.qty}` : `Entrée +${last.qty}`}</p>
          <ItemHeadline item={it} />
        </div>
        <div className="text-right"><p className="text-[12px] text-mute">Reste</p><p className="text-[34px] font-bold leading-none">{it.quantity}</p></div>
      </div>
      {isLow(it) && !last.undone && <p className="mt-2 flex items-center gap-1.5 text-[13.5px] font-medium text-warn"><AlertTriangle className="h-4 w-4" />Stock bas (mini {it.minQuantity}) : pensez à recommander.</p>}
      {!last.undone && <button disabled={pending} onClick={() => start(async () => { const r = await undoMovement(token, last.movementId); if (r.ok) { onItem(r.data!.item); setLast({ ...last, item: r.data!.item, undone: true }); onMoved(); toast.success("Annulé"); } else toast.error(r.message); })} className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-[9px] border border-line bg-white px-3 text-[13.5px] font-medium"><Undo2 className="h-4 w-4" />Annuler ce scan</button>}
    </div>
  );
}

function ItemHeadline({ item }: { item: StockItemDTO }) {
  return (
    <div className="min-w-0">
      <p className="text-[18px] font-semibold leading-tight">{item.name}</p>
      <p className="mt-0.5 text-[13px] text-ink-2">{[item.reference && `Réf. ${item.reference}`, item.brand, item.price ? euros(item.price) : ""].filter(Boolean).join(" · ")}</p>
      {item.location && <p className="mt-1 inline-flex items-center gap-1 rounded-md bg-white/80 px-2 py-0.5 text-[14px] font-semibold"><MapPin className="h-4 w-4" />{item.location}</p>}
    </div>
  );
}

function QtyPill({ item }: { item: StockItemDTO }) {
  const out = item.quantity <= 0;
  return <span className={cn("shrink-0 rounded-full px-2.5 py-0.5 text-[13px] font-semibold", out ? "bg-danger-soft text-danger" : isLow(item) ? "bg-warn-soft text-warn" : "bg-success-soft text-success")}>{out ? "Rupture" : `${item.quantity} en stock`}</span>;
}

function RecentMoves({ items }: { items: StockItemDTO[] }) {
  const low = items.filter(isLow).slice(0, 6);
  const out = items.filter((i) => i.quantity <= 0 && i.minQuantity > 0).length;
  return (
    <div className="rounded-xl border border-line bg-white p-4">
      <p className="text-[14px] font-semibold">À surveiller</p>
      {low.length === 0 ? <p className="mt-1 text-[13px] text-mute">Aucune pièce sous son stock minimum. Indiquez un « stock mini » dans les fiches pour être alerté.</p> : (
        <>
          <p className="mt-0.5 text-[12.5px] text-mute">{out ? `${out} en rupture · ` : ""}{low.length} sous le minimum</p>
          <ul className="mt-2 space-y-1.5">{low.map((i) => <li key={i.id} className="flex items-center justify-between gap-2 text-[13px]"><span className="truncate">{i.name}</span><QtyPill item={i} /></li>)}</ul>
        </>
      )}
    </div>
  );
}

/* ═════════════ Stock ═════════════ */

function StockPanel({ token, items, onItem, onEdit, onImport, onOrder, onMoved }: {
  token: string; items: StockItemDTO[]; onItem: (i: StockItemDTO) => void; onEdit: (i: Partial<StockItemDTO>) => void; onImport: () => void;
  onOrder: (p: Partial<StockOrderDTO>) => void; onMoved: () => void;
}) {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"all" | "low" | "out">("all");
  const [limit, setLimit] = useState(100);
  const [pending, start] = useTransition();
  const toast = useToast();
  const shown = useMemo(() => items.filter((i) => matches(i, q) && (filter === "all" || (filter === "low" ? isLow(i) : i.quantity <= 0))), [items, q, filter]);
  const quick = (i: StockItemDTO, kind: "IN" | "OUT") => start(async () => { const r = await moveItem(token, i.id, kind, 1); if (r.ok) { onItem(r.data!.item); onMoved(); } else toast.error(r.message); });
  const exportCsv = () => {
    const blob = new Blob([toCsv(items)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `stock-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  return (
    <section className="rounded-xl border border-line bg-white">
      <div className="flex flex-wrap items-center gap-2 border-b border-line-2 p-3">
        <div className="relative min-w-[220px] flex-1"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Chercher : référence, code-barres, nom, marque, emplacement…" className="field h-10 pl-9" /></div>
        <select value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)} className="field h-10 w-auto"><option value="all">Toutes les pièces</option><option value="low">Stock bas</option><option value="out">En rupture</option></select>
        <button onClick={() => onEdit({ quantity: 0 })} className="inline-flex h-10 items-center gap-1.5 rounded-[9px] bg-ink px-3.5 text-[13.5px] font-medium text-white"><Plus className="h-4 w-4" />Ajouter une pièce</button>
        <button onClick={onImport} className="inline-flex h-10 items-center gap-1.5 rounded-[9px] border border-line px-3 text-[13.5px] font-medium hover:bg-hover"><Upload className="h-4 w-4" />Importer</button>
        <button onClick={exportCsv} disabled={!items.length} className="inline-flex h-10 items-center gap-1.5 rounded-[9px] border border-line px-3 text-[13.5px] font-medium hover:bg-hover disabled:opacity-50"><Download className="h-4 w-4" />Exporter</button>
      </div>
      {items.length === 0 ? (
        <div className="p-8 text-center">
          <p className="text-[15px] font-semibold">Le stock est vide</p>
          <p className="mx-auto mt-1 max-w-md text-[13.5px] text-mute">Importez votre stock depuis Excel (bouton <b>Importer</b>), ou ajoutez les pièces au fur et à mesure en les scannant en mode <b>Entrée</b>.</p>
          <button onClick={onImport} className="mt-4 inline-flex h-10 items-center gap-1.5 rounded-[9px] bg-ink px-4 text-[14px] font-medium text-white"><Upload className="h-4 w-4" />Importer mon stock</button>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead><tr><th>Pièce</th><th>Référence</th><th>Code-barres</th><th>Emplacement</th><th className="text-right">Qté</th><th className="text-right">Mini</th><th className="text-right">Prix</th><th /></tr></thead>
            <tbody>
              {shown.slice(0, limit).map((i) => (
                <tr key={i.id} className={cn(i.quantity <= 0 && "bg-danger-soft/40")}>
                  <td><button onClick={() => onEdit(i)} className="text-left font-medium hover:underline">{i.name}</button>{i.brand && <div className="text-[12px] text-mute">{i.brand}</div>}</td>
                  <td className="font-mono text-[12.5px]">{i.reference}</td>
                  <td className="font-mono text-[12.5px] text-mute">{i.barcode}</td>
                  <td>{i.location}</td>
                  <td className="text-right"><QtyPill item={i} /></td>
                  <td className="text-right text-mute">{i.minQuantity || ""}</td>
                  <td className="text-right whitespace-nowrap">{i.price ? euros(i.price) : ""}</td>
                  <td className="whitespace-nowrap text-right">
                    <button disabled={pending || i.quantity <= 0} onClick={() => quick(i, "OUT")} title="Sortir 1" className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-line hover:bg-danger-soft disabled:opacity-40"><Minus className="h-4 w-4" /></button>{" "}
                    <button disabled={pending} onClick={() => quick(i, "IN")} title="Entrer 1" className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-line hover:bg-success-soft disabled:opacity-40"><Plus className="h-4 w-4" /></button>{" "}
                    <button onClick={() => onEdit(i)} title="Modifier" className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-line hover:bg-hover"><Pencil className="h-4 w-4" /></button>{" "}
                    {i.quantity <= 0 && <button onClick={() => onOrder({ itemId: i.id, reference: i.reference, name: i.name })} title="À commander" className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-line hover:bg-hover"><ClipboardList className="h-4 w-4" /></button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {shown.length === 0 && <p className="p-6 text-center text-[13.5px] text-mute">Aucune pièce ne correspond.</p>}
          {shown.length > limit && <div className="p-3 text-center"><button onClick={() => setLimit((l) => l + 200)} className="text-[13.5px] font-medium text-accent hover:underline">Afficher plus ({shown.length - limit} restantes)</button></div>}
        </div>
      )}
    </section>
  );
}

/* ═════════════ À commander ═════════════ */

const ORDER_STATUS: Record<string, { label: string; cls: string }> = {
  TODO: { label: "À commander", cls: "bg-danger-soft text-danger" },
  ORDERED: { label: "Commandée", cls: "bg-info-soft text-info" },
  RECEIVED: { label: "Reçue, à remettre", cls: "bg-success-soft text-success" },
};

function OrdersPanel({ token, orders, low, onChanged, onNew }: { token: string; orders: StockOrderDTO[]; low: StockItemDTO[]; onChanged: () => void; onNew: (p: Partial<StockOrderDTO>) => void }) {
  const [pending, start] = useTransition();
  const toast = useToast();
  const set = (o: StockOrderDTO, s: "ORDERED" | "RECEIVED" | "DONE" | "CANCELED") => start(async () => { const r = await setOrderStatus(token, o.id, s); if (r.ok) { if (r.message) toast.success(r.message); onChanged(); } else toast.error(r.message); });
  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
      <section className="rounded-xl border border-line bg-white">
        <header className="flex items-center justify-between gap-3 border-b border-line-2 p-3">
          <div><p className="text-[15px] font-semibold">Demandes des clients</p><p className="text-[12.5px] text-mute">Pièces absentes du stock, à commander chez le fournisseur.</p></div>
          <button onClick={() => onNew({})} className="inline-flex h-10 items-center gap-1.5 rounded-[9px] bg-ink px-3.5 text-[13.5px] font-medium text-white"><Plus className="h-4 w-4" />Nouvelle demande</button>
        </header>
        {orders.length === 0 ? <p className="p-6 text-center text-[13.5px] text-mute">Aucune demande en cours.</p> : (
          <ul className="divide-y divide-line-2">
            {orders.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center gap-3 p-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[14.5px] font-medium">{o.quantity > 1 && <b>{o.quantity} × </b>}{o.name}{o.reference && <span className="ml-1.5 font-mono text-[12.5px] text-mute">{o.reference}</span>}</p>
                  <p className="text-[12.5px] text-mute">{[o.customer, o.phone && <a key="p" href={`tel:${o.phone}`} className="hover:underline">{o.phone}</a>, `le ${when(o.createdAt)}`].filter(Boolean).reduce<ReactNode[]>((a, x, i) => (i ? [...a, " · ", x] : [x]), [])}</p>
                  {o.notes && <p className="text-[12.5px] text-ink-2">{o.notes}</p>}
                </div>
                <span className={cn("rounded-full px-2.5 py-0.5 text-[12.5px] font-semibold", ORDER_STATUS[o.status]?.cls)}>{ORDER_STATUS[o.status]?.label}</span>
                <div className="flex gap-1.5">
                  {o.status === "TODO" && <button disabled={pending} onClick={() => set(o, "ORDERED")} className="inline-flex h-9 items-center gap-1.5 rounded-[9px] border border-line px-2.5 text-[13px] font-medium hover:bg-hover"><Truck className="h-4 w-4" />Commandée</button>}
                  {o.status === "ORDERED" && <button disabled={pending} onClick={() => set(o, "RECEIVED")} title={o.itemId ? "Ajoute la quantité au stock" : undefined} className="inline-flex h-9 items-center gap-1.5 rounded-[9px] border border-line px-2.5 text-[13px] font-medium hover:bg-hover"><PackageCheck className="h-4 w-4" />Reçue</button>}
                  {o.status === "RECEIVED" && <button disabled={pending} onClick={() => set(o, "DONE")} className="inline-flex h-9 items-center gap-1.5 rounded-[9px] bg-success px-2.5 text-[13px] font-medium text-white"><CheckCircle2 className="h-4 w-4" />Remise au client</button>}
                  <button disabled={pending} onClick={() => set(o, "CANCELED")} title="Annuler la demande" className="inline-flex h-9 w-9 items-center justify-center rounded-[9px] border border-line text-mute hover:bg-hover"><X className="h-4 w-4" /></button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="rounded-xl border border-line bg-white p-4">
        <p className="text-[15px] font-semibold">À recommander</p>
        <p className="text-[12.5px] text-mute">Pièces sous leur stock minimum.</p>
        {low.length === 0 ? <p className="mt-3 text-[13px] text-mute">Rien à recommander.</p> : (
          <ul className="mt-3 space-y-2">{low.map((i) => (
            <li key={i.id} className="flex items-center gap-2 text-[13.5px]">
              <span className="min-w-0 flex-1"><span className="block truncate font-medium">{i.name}</span><span className="text-[12px] text-mute">{i.reference}{i.supplier ? ` · ${i.supplier}` : ""}</span></span>
              <QtyPill item={i} />
            </li>
          ))}</ul>
        )}
      </section>
    </div>
  );
}

/* ═════════════ Historique ═════════════ */

const KIND: Record<string, string> = { IN: "Entrée", OUT: "Sortie", ADJUST: "Correction" };

function HistoryPanel({ token, movements, onChanged }: { token: string; movements: StockMovementDTO[]; onChanged: () => void }) {
  const [pending, start] = useTransition();
  const toast = useToast();
  const ask = useConfirm();
  return (
    <section className="overflow-hidden rounded-xl border border-line bg-white">
      <header className="border-b border-line-2 p-3"><p className="text-[15px] font-semibold">Derniers mouvements</p><p className="text-[12.5px] text-mute">Chaque entrée, sortie et correction de stock, la plus récente en haut.</p></header>
      {movements.length === 0 ? <p className="p-6 text-center text-[13.5px] text-mute">Aucun mouvement pour l&apos;instant.</p> : (
        <div className="overflow-x-auto"><table className="tbl">
          <thead><tr><th>Date</th><th>Pièce</th><th>Type</th><th className="text-right">Variation</th><th className="text-right">Stock après</th><th>Note</th><th /></tr></thead>
          <tbody>{movements.map((m) => (
            <tr key={m.id}>
              <td className="whitespace-nowrap text-mute">{when(m.createdAt)}</td>
              <td><span className="font-medium">{m.itemName}</span>{m.itemRef && <span className="ml-1.5 font-mono text-[12px] text-mute">{m.itemRef}</span>}</td>
              <td>{KIND[m.kind] ?? m.kind}</td>
              <td className={cn("text-right font-semibold", m.delta > 0 ? "text-success" : "text-danger")}>{m.delta > 0 ? `+${m.delta}` : m.delta}</td>
              <td className="text-right">{m.balance}</td>
              <td className="text-[12.5px] text-mute">{m.note}</td>
              <td className="text-right"><button disabled={pending} title="Annuler ce mouvement" onClick={async () => { if (!(await ask({ title: "Annuler ce mouvement ?", body: `${KIND[m.kind]} de ${Math.abs(m.delta)} × ${m.itemName}. La quantité en stock sera corrigée.`, confirmLabel: "Annuler le mouvement" }))) return; start(async () => { const r = await undoMovement(token, m.id); if (r.ok) { toast.success("Mouvement annulé"); onChanged(); } else toast.error(r.message); }); }} className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-line text-mute hover:bg-hover"><Undo2 className="h-4 w-4" /></button></td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
    </section>
  );
}

/* ═════════════ Fenêtres ═════════════ */

function Dialog({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, [onClose]);
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={cn("max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl", wide ? "sm:max-w-2xl" : "sm:max-w-lg")} role="dialog" aria-label={title}>
        <div className="mb-4 flex items-center justify-between"><h2 className="text-[17px] font-semibold">{title}</h2><button onClick={onClose} aria-label="Fermer" className="inline-flex h-9 w-9 items-center justify-center rounded-lg hover:bg-hover"><X className="h-4 w-4" /></button></div>
        {children}
      </div>
    </div>
  );
}

function F({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return <label className={cn("block", className)}><span className="label">{label}</span>{children}</label>;
}

function ItemDialog({ token, initial, onClose, onSaved, onDeleted }: { token: string; initial: Partial<StockItemDTO>; onClose: () => void; onSaved: (i: StockItemDTO) => void; onDeleted: (id: string) => void }) {
  const [v, setV] = useState({ barcode: "", reference: "", name: "", brand: "", category: "", location: "", quantity: 0, minQuantity: 0, price: 0, supplier: "", notes: "", ...initial });
  const [priceTxt, setPriceTxt] = useState(initial.price ? (initial.price / 100).toFixed(2).replace(".", ",") : "");
  const [camera, setCamera] = useState(false);
  const [pending, start] = useTransition();
  const toast = useToast();
  const ask = useConfirm();
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((x) => ({ ...x, [k]: e.target.value }));
  const int = (s: string) => Math.max(0, parseInt(s, 10) || 0);
  const save = () => start(async () => {
    const price = Math.round((parseFloat(priceTxt.replace(",", ".")) || 0) * 100);
    const r = await saveItem(token, { id: v.id, barcode: v.barcode, reference: v.reference, name: v.name, brand: v.brand, category: v.category, location: v.location, quantity: v.quantity, minQuantity: v.minQuantity, price, supplier: v.supplier, notes: v.notes });
    if (r.ok) { toast.success(r.message ?? "Enregistré"); onSaved(r.data!.item); } else toast.error(r.message);
  });
  return (
    <Dialog title={v.id ? "Modifier la pièce" : "Nouvelle pièce"} onClose={onClose} wide>
      <form onSubmit={(e) => { e.preventDefault(); save(); }} className="grid gap-3 sm:grid-cols-2">
        <F label="Désignation *" className="sm:col-span-2"><input autoFocus={!!(initial.barcode || initial.reference)} required value={v.name} onChange={set("name")} placeholder="ex. Plaquettes de frein avant" className="field h-10" /></F>
        <F label="Référence (fabricant / OEM)"><input value={v.reference} onChange={set("reference")} className="field h-10 font-mono" /></F>
        <F label="Code-barres"><div className="flex gap-1.5"><input value={v.barcode} onChange={set("barcode")} placeholder="scannez ici" className="field h-10 font-mono" /><button type="button" onClick={() => setCamera(true)} title="Scanner avec la caméra" className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[9px] border border-line hover:bg-hover"><Camera className="h-4 w-4" /></button></div></F>
        <F label="Marque"><input value={v.brand} onChange={set("brand")} placeholder="Bosch, Valeo…" className="field h-10" /></F>
        <F label="Catégorie"><input value={v.category} onChange={set("category")} placeholder="Freinage, filtres, huile…" className="field h-10" /></F>
        <F label="Emplacement"><input value={v.location} onChange={set("location")} placeholder="Rayon B, étagère 3" className="field h-10" /></F>
        <F label="Fournisseur"><input value={v.supplier} onChange={set("supplier")} className="field h-10" /></F>
        <F label={v.id ? "Quantité en stock (correction)" : "Quantité en stock"}><input value={v.quantity} onChange={(e) => setV((x) => ({ ...x, quantity: int(e.target.value) }))} inputMode="numeric" className="field h-10" /></F>
        <F label="Stock mini (alerte)"><input value={v.minQuantity} onChange={(e) => setV((x) => ({ ...x, minQuantity: int(e.target.value) }))} inputMode="numeric" className="field h-10" /></F>
        <F label="Prix de vente (€)"><input value={priceTxt} onChange={(e) => setPriceTxt(e.target.value)} inputMode="decimal" placeholder="0,00" className="field h-10" /></F>
        <F label="Notes" className="sm:col-span-2"><textarea value={v.notes} onChange={set("notes")} rows={2} placeholder="Véhicules compatibles, remarque…" className="field" /></F>
        <div className="flex flex-wrap items-center gap-2 pt-1 sm:col-span-2">
          <button type="submit" disabled={pending} className="inline-flex h-10 items-center gap-1.5 rounded-[9px] bg-ink px-4 text-[14px] font-medium text-white disabled:opacity-50">{pending && <Loader2 className="h-4 w-4 animate-spin" />}Enregistrer</button>
          <button type="button" onClick={onClose} className="h-10 rounded-[9px] px-3 text-[14px] text-mute hover:bg-hover">Annuler</button>
          {v.id && <button type="button" disabled={pending} onClick={async () => { if (!(await ask({ title: `Supprimer « ${v.name} » ?`, body: "La fiche et son historique seront supprimés.", confirmLabel: "Supprimer", danger: true }))) return; start(async () => { const r = await deleteItem(token, v.id!); if (r.ok) { toast.success("Pièce supprimée"); onDeleted(v.id!); } else toast.error(r.message); }); }} className="ml-auto inline-flex h-10 items-center gap-1.5 rounded-[9px] px-3 text-[13.5px] text-danger hover:bg-danger-soft"><Trash2 className="h-4 w-4" />Supprimer</button>}
        </div>
      </form>
      {camera && <CameraScanner onCode={(c) => { setV((x) => ({ ...x, barcode: c })); setCamera(false); }} onClose={() => setCamera(false)} />}
    </Dialog>
  );
}

function OrderDialog({ token, initial, onClose, onSaved }: { token: string; initial: Partial<StockOrderDTO>; onClose: () => void; onSaved: (o: StockOrderDTO) => void }) {
  const [v, setV] = useState({ name: "", reference: "", quantity: 1, customer: "", phone: "", notes: "", ...initial });
  const [pending, start] = useTransition();
  const toast = useToast();
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((x) => ({ ...x, [k]: e.target.value }));
  return (
    <Dialog title="Pièce à commander" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await createOrder(token, { itemId: v.itemId ?? null, name: v.name, reference: v.reference, quantity: v.quantity, customer: v.customer, phone: v.phone, notes: v.notes }); if (r.ok) { toast.success(r.message ?? "Ajoutée"); onSaved(r.data!.order); } else toast.error(r.message); }); }} className="grid gap-3 sm:grid-cols-2">
        <F label="Pièce *" className="sm:col-span-2"><input autoFocus required value={v.name} onChange={set("name")} placeholder="ex. Disque de frein avant Golf 7" className="field h-10" /></F>
        <F label="Référence"><input value={v.reference} onChange={set("reference")} className="field h-10 font-mono" /></F>
        <F label="Quantité"><input value={v.quantity} onChange={(e) => setV((x) => ({ ...x, quantity: Math.max(1, parseInt(e.target.value, 10) || 1) }))} inputMode="numeric" className="field h-10" /></F>
        <F label="Client"><input value={v.customer} onChange={set("customer")} placeholder="Nom du client" className="field h-10" /></F>
        <F label="Téléphone"><input value={v.phone} onChange={set("phone")} inputMode="tel" placeholder="pour le prévenir" className="field h-10" /></F>
        <F label="Note" className="sm:col-span-2"><input value={v.notes} onChange={set("notes")} placeholder="Véhicule, acompte versé…" className="field h-10" /></F>
        <div className="flex gap-2 pt-1 sm:col-span-2">
          <button type="submit" disabled={pending} className="inline-flex h-10 items-center gap-1.5 rounded-[9px] bg-ink px-4 text-[14px] font-medium text-white disabled:opacity-50">{pending && <Loader2 className="h-4 w-4 animate-spin" />}Ajouter à la liste</button>
          <button type="button" onClick={onClose} className="h-10 rounded-[9px] px-3 text-[14px] text-mute hover:bg-hover">Annuler</button>
        </div>
      </form>
    </Dialog>
  );
}

function ImportDialog({ token, onClose, onDone }: { token: string; onClose: () => void; onDone: () => void }) {
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState("");
  const [mode, setMode] = useState<"replace" | "add">("replace");
  const [pending, start] = useTransition();
  const toast = useToast();
  const lines = text.trim() ? text.trim().split(/\r?\n/).length - 1 : 0;
  return (
    <Dialog title="Importer le stock" onClose={onClose} wide>
      <div className="space-y-3 text-[13.5px]">
        <p className="text-ink-2">Depuis <b>Excel</b> : sélectionnez le tableau (avec la ligne des titres), copiez-le et collez-le ci-dessous. Ou enregistrez-le en <b>CSV</b> et choisissez le fichier.</p>
        <p className="text-mute">Colonnes reconnues : Référence, Désignation, Code-barres (EAN), Marque, Catégorie, Emplacement, Quantité, Stock mini, Prix, Fournisseur. Les pièces déjà présentes (même code-barres ou référence) sont mises à jour.</p>
        <label className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-[9px] border border-line px-3 font-medium hover:bg-hover"><Upload className="h-4 w-4" />{fileName || "Choisir un fichier CSV"}
          <input type="file" accept=".csv,.txt,text/csv" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; setFileName(f.name); const buf = await f.arrayBuffer(); let t = new TextDecoder("utf-8").decode(buf); if (t.includes("\uFFFD")) t = new TextDecoder("windows-1252").decode(buf); setText(t); }} />
        </label>
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={8} placeholder={"Référence\tDésignation\tQuantité\tEmplacement\n0986494527\tPlaquettes avant Bosch\t4\tB3"} className="field font-mono text-[12.5px]" />
        <fieldset className="space-y-1.5">
          <label className="flex items-start gap-2"><input type="radio" checked={mode === "replace"} onChange={() => setMode("replace")} className="mt-1" /><span><b>Remplacer les quantités</b> par celles du fichier <span className="text-mute">(inventaire complet)</span></span></label>
          <label className="flex items-start gap-2"><input type="radio" checked={mode === "add"} onChange={() => setMode("add")} className="mt-1" /><span><b>Ajouter</b> les quantités du fichier au stock <span className="text-mute">(bon de livraison)</span></span></label>
        </fieldset>
        <div className="flex gap-2 pt-1">
          <button disabled={pending || !lines} onClick={() => start(async () => { const r = await importItems(token, text, mode); if (r.ok) { toast.success(r.message ?? "Importé"); onDone(); } else toast.error(r.message); })} className="inline-flex h-10 items-center gap-1.5 rounded-[9px] bg-ink px-4 text-[14px] font-medium text-white disabled:opacity-50">{pending && <Loader2 className="h-4 w-4 animate-spin" />}{lines ? `Importer ${lines} ligne${lines > 1 ? "s" : ""}` : "Importer"}</button>
          <button onClick={onClose} className="h-10 rounded-[9px] px-3 text-[14px] text-mute hover:bg-hover">Annuler</button>
        </div>
      </div>
    </Dialog>
  );
}
