import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Field, Input } from "@/components/ui/fields";
import { login } from "../actions/auth";

export const metadata = { title: "Connexion" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <main className="grid min-h-screen lg:grid-cols-[1fr_1.1fr]">
      <div className="flex flex-col justify-between p-8 sm:p-12">
        <Brand />
        <div className="mx-auto w-full max-w-sm">
          <h1 className="text-[26px] font-semibold tracking-[-0.025em]">Bon retour.</h1>
          <p className="mt-1.5 text-[13.5px] text-mute">Connectez-vous à votre studio de production.</p>
          <ActionForm action={login} className="mt-8 space-y-4">
            <input type="hidden" name="next" value={next ?? ""} />
            <Field label="Email"><Input name="email" type="email" autoComplete="email" required autoFocus /></Field>
            <Field label="Mot de passe"><Input name="password" type="password" autoComplete="current-password" required /></Field>
            <SubmitButton className="w-full" size="lg" pendingLabel="Connexion…">Se connecter</SubmitButton>
          </ActionForm>
        </div>
        <p className="text-[12px] text-faint">Accès réservé à l&apos;agence.</p>
      </div>
      <div className="relative hidden overflow-hidden bg-ink lg:block">
        <div className="absolute inset-0 opacity-[0.07] [background-image:linear-gradient(#fff_1px,transparent_1px),linear-gradient(90deg,#fff_1px,transparent_1px)] [background-size:44px_44px]" />
        <div className="relative flex h-full flex-col justify-end p-14 text-white">
          <p className="max-w-md text-[30px] font-medium leading-[1.15] tracking-[-0.025em]">Des sites professionnels, livrés vite, pour les commerces de votre ville.</p>
          <div className="mt-10 grid max-w-md grid-cols-3 gap-6 text-[12.5px] text-white/60">
            <div><div className="text-[13px] font-medium text-white">Collecte</div>Brief et contenus client</div>
            <div><div className="text-[13px] font-medium text-white">Production</div>IA, templates, éditeur</div>
            <div><div className="text-[13px] font-medium text-white">Suivi</div>Devis, publication, revenus</div>
          </div>
        </div>
      </div>
    </main>
  );
}

function Brand() {
  return (
    <div className="flex items-center gap-2.5">
      <span className="flex h-7 w-7 items-center justify-center rounded-[8px] bg-ink text-[13px] font-bold text-white">A</span>
      <span className="text-[14.5px] font-semibold tracking-[-0.01em]">Atelier</span>
    </div>
  );
}
