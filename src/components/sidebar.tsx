"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  LayoutDashboard, Plus, FolderKanban, Users, Wand2, LayoutTemplate, Package, Puzzle, FileText, Search, Nfc, Globe, Wrench, Receipt, Settings, LogOut, Menu, X, Sofa, Calculator,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { logout } from "@/app/actions/auth";
import { useRouter } from "next/navigation";
import { ThemeToggle } from "@/components/ui/theme-toggle";

const NAV: { group?: string; items: { href: string; label: string; icon: typeof LayoutDashboard; exact?: boolean }[] }[] = [
  { items: [
    { href: "/", label: "Dashboard", icon: LayoutDashboard, exact: true },
    { href: "/projets/nouveau", label: "Nouveau projet", icon: Plus, exact: true },
  ] },
  { group: "Production", items: [
    { href: "/projets", label: "Projets", icon: FolderKanban },
    { href: "/clients", label: "Clients", icon: Users },
    { href: "/createur", label: "Créateur de sites", icon: Wand2 },
    { href: "/templates", label: "Templates", icon: LayoutTemplate },
    { href: "/decorateur", label: "Décorateur intérieur", icon: Sofa },
  ] },
  { group: "Commercial", items: [
    { href: "/packs", label: "Packs & tarifs", icon: Package },
    { href: "/options", label: "Options", icon: Puzzle },
    { href: "/devis", label: "Devis", icon: FileText },
  ] },
  { group: "Services", items: [
    { href: "/seo", label: "Google & SEO", icon: Search },
    { href: "/nfc", label: "Plaques NFC", icon: Nfc },
    { href: "/domaines", label: "Domaines & hébergement", icon: Globe },
    { href: "/maintenance", label: "Maintenance", icon: Wrench },
  ] },
  { group: "Finances", items: [
    { href: "/facturation", label: "Facturation", icon: Receipt },
    { href: "/comptabilite", label: "Comptabilité", icon: Calculator },
  ] },
];

export function Sidebar({ userName, agencyName }: { userName: string; agencyName: string }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const router = useRouter();
  useEffect(() => setOpen(false), [path]);
  const isActive = (href: string, exact?: boolean) => (exact ? path === href : path === href || (path.startsWith(href + "/") && !(href === "/projets" && path === "/projets/nouveau")));

  const content = (
    <div className="flex h-full flex-col">
      <div className="flex h-14 items-center gap-2.5 px-4">
        <span className="flex h-7 w-7 items-center justify-center rounded-[8px] bg-ink text-[13px] font-bold text-white">{agencyName.charAt(0).toUpperCase() || "A"}</span>
        <span className="truncate text-[14px] font-semibold tracking-[-0.01em]">{agencyName}</span>
      </div>
      <nav className="scroll-thin flex-1 space-y-5 overflow-y-auto px-2.5 pb-4 pt-2">
        {NAV.map((g, i) => (
          <div key={i}>
            {g.group && <div className="px-2 pb-1.5 text-[11px] font-medium uppercase tracking-[0.08em] text-faint">{g.group}</div>}
            <ul className="space-y-px">
              {g.items.map((it) => {
                const active = isActive(it.href, it.exact);
                const Icon = it.icon;
                return (
                  <li key={it.href}>
                    <Link href={it.href} className={cn("group flex h-8 items-center gap-2.5 rounded-[8px] px-2 text-[13.5px] transition-colors", active ? "bg-white font-medium text-ink shadow-[0_0_0_1px_var(--color-line),0_1px_2px_rgb(0_0_0/0.04)]" : "text-ink-2 hover:bg-[#ecebe7] hover:text-ink")}>
                      <Icon className={cn("h-[15px] w-[15px]", active ? "text-accent" : "text-mute group-hover:text-ink-2")} strokeWidth={1.9} />
                      {it.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
      <div className="border-t border-line px-2.5 py-2.5">
        <Link href="/parametres" className={cn("flex h-8 items-center gap-2.5 rounded-[8px] px-2 text-[13.5px]", isActive("/parametres") ? "bg-white font-medium shadow-[0_0_0_1px_var(--color-line)]" : "text-ink-2 hover:bg-[#ecebe7]")}>
          <Settings className="h-[15px] w-[15px] text-mute" strokeWidth={1.9} /> Paramètres
        </Link>
        <div className="mt-1 flex items-center justify-between gap-2 px-2 py-1.5">
          <div className="min-w-0">
            <div className="truncate text-[12.5px] font-medium">{userName}</div>
          </div>
          <div className="flex items-center gap-1.5">
            <ThemeToggle />
            <button title="Se déconnecter" aria-label="Se déconnecter" className="rounded-md p-1.5 text-mute hover:bg-[#ecebe7] hover:text-ink" onClick={async () => { const r = await logout(); router.push(r.redirect); router.refresh(); }}>
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[236px] border-r border-line bg-[#f1f0ed] lg:block">{content}</aside>
      <div className="sticky top-0 z-30 flex h-12 items-center justify-between border-b border-line bg-[#f1f0ed]/95 px-3 backdrop-blur lg:hidden">
        <button onClick={() => setOpen(true)} className="rounded-md p-1.5 hover:bg-hover" aria-label="Ouvrir le menu"><Menu className="h-5 w-5" /></button>
        <span className="text-[14px] font-semibold">{agencyName}</span>
        <Link href="/projets/nouveau" className="rounded-md p-1.5 hover:bg-hover" aria-label="Nouveau projet"><Plus className="h-5 w-5" /></Link>
      </div>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" onClick={() => setOpen(false)}>
          <div className="absolute inset-0 bg-black/25" />
          <aside className="absolute inset-y-0 left-0 w-[264px] animate-in bg-[#f1f0ed] shadow-pop" onClick={(e) => e.stopPropagation()}>
            <button onClick={() => setOpen(false)} className="absolute right-2 top-3 rounded-md p-1.5 hover:bg-hover" aria-label="Fermer"><X className="h-4 w-4" /></button>
            {content}
          </aside>
        </div>
      )}
    </>
  );
}
