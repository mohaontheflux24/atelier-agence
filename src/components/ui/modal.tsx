"use client";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

const CloseCtx = createContext<(() => void) | null>(null);
export function useModalClose() {
  return useContext(CloseCtx);
}

export function Modal({ trigger, title, description, children, size = "md" }: { trigger: ReactNode; title: ReactNode; description?: ReactNode; children: ReactNode; size?: "sm" | "md" | "lg" | "xl" }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", k);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", k); document.body.style.overflow = ""; };
  }, [open]);
  const w = { sm: "max-w-md", md: "max-w-xl", lg: "max-w-3xl", xl: "max-w-5xl" }[size];
  return (
    <>
      <span className="contents" onClick={() => setOpen(true)}>{trigger}</span>
      {open && (
        <div className="fixed inset-0 z-[80] flex items-start justify-center overflow-y-auto bg-black/25 p-3 backdrop-blur-[2px] sm:p-8" onMouseDown={() => setOpen(false)}>
          <div role="dialog" aria-modal className={cn("my-auto w-full animate-in rounded-2xl border border-line bg-white shadow-pop", w)} onMouseDown={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-4 border-b border-line-2 px-5 py-4">
              <div>
                <h2 className="text-[15.5px] font-semibold tracking-[-0.01em]">{title}</h2>
                {description && <p className="mt-0.5 text-[13px] text-mute">{description}</p>}
              </div>
              <button className="rounded-md p-1 text-mute hover:bg-hover hover:text-ink" onClick={() => setOpen(false)} aria-label="Fermer"><X className="h-4 w-4" /></button>
            </div>
            <CloseCtx.Provider value={() => setOpen(false)}>
              <div className="px-5 py-4">{children}</div>
            </CloseCtx.Provider>
          </div>
        </div>
      )}
    </>
  );
}
