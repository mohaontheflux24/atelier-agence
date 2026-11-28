"use client";
import { createContext, useContext, useTransition, type ReactNode, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useConfirm, useToast } from "./feedback";
import { useModalClose } from "./modal";
import { buttonClass } from "./button";
import type { ActionResult } from "@/lib/action";

const PendingCtx = createContext(false);

type Confirm = string | { title: string; body?: string; confirmLabel?: string; danger?: boolean };

export function ActionForm({ action, children, className, confirm, resetOnSuccess, successMessage, id }: {
  action: (f: FormData) => Promise<ActionResult>;
  children: ReactNode;
  className?: string;
  confirm?: Confirm;
  resetOnSuccess?: boolean;
  successMessage?: string;
  id?: string;
}) {
  const [pending, start] = useTransition();
  const router = useRouter();
  const toast = useToast();
  const ask = useConfirm();
  const closeModal = useModalClose();
  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    if (confirm && !(await ask(typeof confirm === "string" ? { title: confirm } : confirm))) return;
    const data = new FormData(form);
    const sub = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    if (sub?.name) data.set(sub.name, sub.value);
    start(async () => {
      const r = await action(data);
      if (r.ok) {
        if (r.message !== "") toast.success(r.message ?? successMessage ?? "Enregistré");
        if (resetOnSuccess) form.reset();
        closeModal?.();
        if (r.redirect) router.push(r.redirect);
        else router.refresh();
      } else toast.error(r.message);
    });
  }
  return (
    <PendingCtx.Provider value={pending}>
      <form id={id} onSubmit={onSubmit} className={className} aria-busy={pending}>
        {children}
      </form>
    </PendingCtx.Provider>
  );
}

export function SubmitButton({ children, variant = "primary", size = "md", className, name, value, pendingLabel }: { children: ReactNode; variant?: "primary" | "secondary" | "ghost" | "danger" | "accent"; size?: "sm" | "md" | "lg" | "icon"; className?: string; name?: string; value?: string; pendingLabel?: string }) {
  const pending = useContext(PendingCtx);
  return (
    <button type="submit" name={name} value={value} disabled={pending} className={buttonClass(variant, size, className)}>
      {pending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
      {pending && pendingLabel ? pendingLabel : children}
    </button>
  );
}

/** Bouton déclenchant une server action liée (sans formulaire visible). */
export function ActionButton({ action, children, confirm, variant = "secondary", size = "sm", className, title, successMessage }: {
  action: () => Promise<ActionResult>;
  children: ReactNode;
  confirm?: Confirm;
  variant?: "primary" | "secondary" | "ghost" | "danger" | "accent";
  size?: "sm" | "md" | "lg" | "icon";
  className?: string;
  title?: string;
  successMessage?: string;
}) {
  const [pending, start] = useTransition();
  const router = useRouter();
  const toast = useToast();
  const ask = useConfirm();
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      disabled={pending}
      className={buttonClass(variant, size, className)}
      onClick={async () => {
        if (confirm && !(await ask(typeof confirm === "string" ? { title: confirm } : confirm))) return;
        start(async () => {
          const r = await action();
          if (r.ok) {
            if (r.message !== "") toast.success(r.message ?? successMessage ?? "Fait");
            if (r.redirect) router.push(r.redirect);
            else router.refresh();
          } else toast.error(r.message);
        });
      }}
    >
      {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
      {children}
    </button>
  );
}
