"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Lock } from "lucide-react";
import { loginShop } from "@/app/actions/stock-shop";

export function PinLogin({ token, shopName }: { token: string; shopName: string }) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas p-4">
      <form onSubmit={(e) => { e.preventDefault(); setError(""); start(async () => { const r = await loginShop(token, pin); if (r.ok) router.refresh(); else { setError(r.message); setPin(""); } }); }} className="w-full max-w-sm rounded-2xl border border-line bg-white p-6 text-center shadow-sm">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-canvas"><Lock className="h-5 w-5 text-mute" /></span>
        <h1 className="mt-3 text-[19px] font-semibold">{shopName}</h1>
        <p className="mt-1 text-[13.5px] text-mute">Gestion du stock — entrez le code du magasin</p>
        <input autoFocus value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 8))} inputMode="numeric" autoComplete="one-time-code" type="password" aria-label="Code du magasin" placeholder="••••" className="field mt-5 h-14 text-center text-[26px] tracking-[0.5em]" />
        {error && <p className="mt-2 text-[13.5px] text-danger">{error}</p>}
        <button disabled={pending || pin.length < 4} className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-[10px] bg-ink text-[15px] font-medium text-white disabled:opacity-50">{pending && <Loader2 className="h-4 w-4 animate-spin" />}Entrer</button>
        <p className="mt-4 text-[12px] text-faint">Cet ordinateur reste connecté : le code n'est demandé qu'une fois.</p>
      </form>
    </main>
  );
}
