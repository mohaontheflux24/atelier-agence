import { PageHeader } from "@/components/ui/page";
import { aiStatus } from "@/lib/ai/claude";
import { DecorClient } from "./decor-client";

export const metadata = { title: "Décorateur intérieur" };

export default function DecorateurPage() {
  return (
    <>
      <PageHeader
        title="Décorateur intérieur"
        description="Déposez les photos d'une pièce : l'IA l'analyse et propose 3 concepts de rénovation (ambiance, palette, matériaux, changements concrets et budget)."
      />
      <DecorClient aiReady={aiStatus().configured} />
    </>
  );
}
