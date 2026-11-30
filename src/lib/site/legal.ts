import type { Brief } from "../brief";
import { newId, type Page, type SiteDoc } from "./schema";

/**
 * Génère les pages "Mentions légales" et "Politique de confidentialité (RGPD)"
 * au format belge, à partir des infos de l'agence (conception), du commerce
 * (éditeur du site) et des éventuelles infos légales du brief.
 * Les données manquantes apparaissent en "[à compléter]" (modifiable dans l'éditeur).
 */
export interface LegalAgency {
  agencyName: string;
  legalName?: string;
  website?: string;
  email?: string;
}

const val = (v: string | undefined, placeholder = "[à compléter]") => (v && v.trim() ? v.trim() : placeholder);

function page(slug: string, title: string, body: string): Page {
  return {
    id: newId("p"),
    slug,
    title,
    inNav: false,
    seo: { title, description: "", keywords: [], ogImage: "", noindex: true },
    sections: [{ id: newId("txt"), type: "text", variant: "narrow", props: { title, body } }],
  };
}

export function buildLegalPages(doc: SiteDoc, brief: Brief, agency: LegalAgency): Page[] {
  const m = doc.meta;
  const name = m.businessName;
  const addr = [m.address, [m.postalCode, m.city].filter(Boolean).join(" ")].filter(Boolean).join(", ") || "[adresse à compléter]";
  const forme = brief.legalForm ? `${brief.legalForm} — ` : "";
  const agenceNom = agency.legalName ? `${agency.agencyName} (${agency.legalName})` : agency.agencyName;
  const agenceSite = agency.website ? ` — ${agency.website}` : "";

  const mentions = [
    `**Éditeur du site**\n${forme}${name}\n${addr}`,
    `Numéro d'entreprise (BCE) : ${val(brief.companyNumber)}\nNuméro de TVA : ${val(brief.vatNumber)}`,
    `Téléphone : ${val(m.phone, "[téléphone à compléter]")}\nEmail : ${val(m.email, "[email à compléter]")}\nResponsable de la publication : ${val(brief.legalRep, name)}`,
    `**Conception et réalisation**\nCe site a été conçu et réalisé par ${agenceNom}${agenceSite}.`,
    `**Hébergement**\nCe site est hébergé par Vercel Inc., 340 S Lemon Avenue #4133, Walnut, CA 91789, États-Unis — vercel.com.`,
    `**Propriété intellectuelle**\nL'ensemble des contenus de ce site (textes, images, logo, mise en page) est protégé par le droit d'auteur. Toute reproduction, même partielle, sans autorisation écrite est interdite.`,
    `**Responsabilité**\n${name} s'efforce d'assurer l'exactitude des informations publiées. Des erreurs ou omissions peuvent toutefois survenir : merci de les signaler afin qu'elles soient corrigées.`,
  ].join("\n\n");

  const privacy = [
    `Cette politique explique quelles données personnelles sont collectées via ce site et comment elles sont utilisées, conformément au Règlement général sur la protection des données (RGPD).`,
    `**Responsable du traitement**\n${name}, ${addr}. Contact : ${val(m.email, "[email à compléter]")}.`,
    `**Données collectées**\nLorsque vous utilisez un formulaire (contact, demande de devis), nous collectons uniquement les données que vous fournissez : nom, adresse email, numéro de téléphone et le contenu de votre message. Aucune donnée n'est collectée à votre insu.`,
    `**Finalité**\nCes données servent exclusivement à répondre à votre demande et, le cas échéant, à établir un devis. Elles ne sont ni vendues, ni louées, ni transmises à des tiers à des fins commerciales.`,
    `**Base légale**\nLe traitement repose sur votre consentement et sur l'intérêt légitime à répondre à votre demande (RGPD, article 6).`,
    `**Durée de conservation**\nVos données sont conservées le temps nécessaire au traitement de votre demande, puis supprimées ou archivées de façon sécurisée.`,
    `**Vos droits**\nVous disposez d'un droit d'accès, de rectification, d'effacement, de limitation, d'opposition et de portabilité de vos données. Pour les exercer, écrivez à ${val(m.email, "[email à compléter]")}.`,
    `**Réclamation**\nVous pouvez introduire une réclamation auprès de l'Autorité de protection des données (APD) : Rue de la Presse 35, 1000 Bruxelles — autoriteprotectiondonnees.be.`,
    `**Cookies**\nCe site n'utilise pas de cookies de suivi publicitaire. Les éventuels cookies techniques servent uniquement au bon fonctionnement du site.`,
  ].join("\n\n");

  return [page("mentions-legales", "Mentions légales", mentions), page("confidentialite", "Politique de confidentialité", privacy)];
}

/** Remplace (ou ajoute) les pages légales d'un site par des versions belges à jour. */
export function ensureLegalPages(doc: SiteDoc, brief: Brief, agency: LegalAgency): SiteDoc {
  const legalSlugs = new Set(["mentions-legales", "confidentialite", "politique-de-confidentialite", "mentions"]);
  const pages = doc.pages.filter((p) => !legalSlugs.has(p.slug));
  return { ...doc, pages: [...pages, ...buildLegalPages(doc, brief, agency)] };
}
