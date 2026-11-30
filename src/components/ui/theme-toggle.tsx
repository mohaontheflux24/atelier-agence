"use client";
import { useEffect, useState } from "react";
import { Sun, Moon } from "lucide-react";
import { cn } from "@/lib/utils";

/** Sélecteur de thème clair (soleil) / sombre (lune) pour l'outil. Mémorisé par navigateur. */
export function ThemeToggle() {
  const [theme, setTheme] = useState<"light" | "dark">("light");
  useEffect(() => {
    setTheme(document.documentElement.dataset.theme === "dark" ? "dark" : "light");
  }, []);
  const apply = (t: "light" | "dark") => {
    setTheme(t);
    document.documentElement.dataset.theme = t === "dark" ? "dark" : "";
    try { localStorage.setItem("theme", t); } catch { /* stockage indisponible */ }
  };
  return (
    <div className="inline-flex items-center gap-0.5 rounded-full border border-line bg-canvas p-0.5" role="group" aria-label="Thème clair ou sombre">
      <button type="button" onClick={() => apply("light")} aria-pressed={theme === "light"} title="Thème clair" className={cn("inline-flex h-6 w-6 items-center justify-center rounded-full transition-colors", theme === "light" ? "bg-panel text-gold shadow-[0_0_0_1px_var(--color-line)]" : "text-mute hover:text-ink")}><Sun className="h-3.5 w-3.5" /></button>
      <button type="button" onClick={() => apply("dark")} aria-pressed={theme === "dark"} title="Thème sombre" className={cn("inline-flex h-6 w-6 items-center justify-center rounded-full transition-colors", theme === "dark" ? "bg-panel text-info shadow-[0_0_0_1px_var(--color-line)]" : "text-mute hover:text-ink")}><Moon className="h-3.5 w-3.5" /></button>
    </div>
  );
}
