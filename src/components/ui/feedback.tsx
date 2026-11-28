"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { CheckCircle2, AlertCircle, X, Info } from "lucide-react";
import { cn } from "@/lib/utils";

/* ---------------- Toasts ---------------- */
type Toast = { id: number; kind: "success" | "error" | "info"; text: string };
const ToastCtx = createContext<{ push: (k: Toast["kind"], t: string) => void } | null>(null);

export function useToast() {
  const c = useContext(ToastCtx);
  return {
    success: (t: string) => c?.push("success", t),
    error: (t: string) => c?.push("error", t),
    info: (t: string) => c?.push("info", t),
  };
}

/* ---------------- Confirmation ---------------- */
type ConfirmOpts = { title: string; body?: string; confirmLabel?: string; danger?: boolean };
const ConfirmCtx = createContext<((o: ConfirmOpts) => Promise<boolean>) | null>(null);
export function useConfirm() {
  const c = useContext(ConfirmCtx);
  return c ?? (async (o: ConfirmOpts) => window.confirm(o.title));
}

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const idRef = useRef(0);
  const push = useCallback((kind: Toast["kind"], text: string) => {
    const id = ++idRef.current;
    setToasts((t) => [...t.slice(-3), { id, kind, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === "error" ? 7000 : 3800);
  }, []);

  const [dlg, setDlg] = useState<(ConfirmOpts & { resolve: (v: boolean) => void }) | null>(null);
  const confirm = useCallback((o: ConfirmOpts) => new Promise<boolean>((resolve) => setDlg({ ...o, resolve })), []);
  const close = (v: boolean) => { dlg?.resolve(v); setDlg(null); };
  useEffect(() => {
    if (!dlg) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") close(false); if (e.key === "Enter") close(true); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });

  return (
    <ToastCtx.Provider value={{ push }}>
      <ConfirmCtx.Provider value={confirm}>
        {children}
        <div className="pointer-events-none fixed bottom-4 right-4 z-[100] flex w-[min(380px,calc(100vw-32px))] flex-col gap-2" aria-live="polite">
          {toasts.map((t) => (
            <div key={t.id} className="pointer-events-auto flex animate-in items-start gap-2.5 rounded-xl border border-line bg-white px-3.5 py-3 text-[13.5px] shadow-pop">
              {t.kind === "success" ? <CheckCircle2 className="mt-px h-4 w-4 shrink-0 text-success" /> : t.kind === "error" ? <AlertCircle className="mt-px h-4 w-4 shrink-0 text-danger" /> : <Info className="mt-px h-4 w-4 shrink-0 text-info" />}
              <span className="min-w-0 flex-1">{t.text}</span>
              <button onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))} className="text-faint hover:text-ink" aria-label="Fermer"><X className="h-3.5 w-3.5" /></button>
            </div>
          ))}
        </div>
        {dlg && (
          <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/25 p-4 backdrop-blur-[2px]" onMouseDown={() => close(false)}>
            <div role="alertdialog" aria-modal className="w-full max-w-sm animate-in rounded-2xl border border-line bg-white p-5 shadow-pop" onMouseDown={(e) => e.stopPropagation()}>
              <p className="text-[15px] font-semibold">{dlg.title}</p>
              {dlg.body && <p className="mt-1.5 text-[13.5px] text-mute">{dlg.body}</p>}
              <div className="mt-5 flex justify-end gap-2">
                <button className="h-9 rounded-[9px] border border-line px-3.5 text-[13.5px] font-medium hover:bg-hover" onClick={() => close(false)}>Annuler</button>
                <button autoFocus className={cn("h-9 rounded-[9px] px-3.5 text-[13.5px] font-medium text-white", dlg.danger ? "bg-danger hover:bg-[#9a1d13]" : "bg-ink hover:bg-black")} onClick={() => close(true)}>{dlg.confirmLabel ?? "Confirmer"}</button>
              </div>
            </div>
          </div>
        )}
      </ConfirmCtx.Provider>
    </ToastCtx.Provider>
  );
}
