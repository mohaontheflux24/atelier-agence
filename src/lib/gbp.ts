export type GbpStatus = "TODO" | "DONE" | "CLIENT" | "NA";
export interface GbpItem { key: string; label: string; hint: string; status: GbpStatus; note: string; group: string }

export const GBP_DEFAULT: Omit<GbpItem, "status" | "note">[] = [
  { group: "Accès", key: "access", label: "Accès à la fiche obtenu", hint: "Le client vous ajoute comme gestionnaire depuis son compte Google (Paramètres de la fiche → Utilisateurs). Aucune modification n'est possible sans cet accès." },
  { group: "Accès", key: "verification", label: "Fiche validée par Google", hint: "La validation (vidéo, courrier, téléphone) est effectuée par le propriétaire. À créer si la fiche n'existe pas." },
  { group: "Informations", key: "name", label: "Nom de l'établissement conforme", hint: "Nom réel, sans mots-clés ajoutés (règle Google)." },
  { group: "Informations", key: "categories", label: "Catégorie principale et secondaires", hint: "La catégorie principale est la plus importante pour le référencement local." },
  { group: "Informations", key: "description", label: "Description professionnelle", hint: "750 caractères max. Activité, spécialités, zone, sans lien ni prix." },
  { group: "Informations", key: "contact", label: "Téléphone et site web", hint: "Identiques à ceux du site (cohérence NAP)." },
  { group: "Informations", key: "hours", label: "Horaires (et horaires exceptionnels)", hint: "" },
  { group: "Informations", key: "address", label: "Adresse ou zone d'intervention", hint: "Adresse masquée + zone pour les métiers qui se déplacent." },
  { group: "Informations", key: "services", label: "Services / produits renseignés", hint: "" },
  { group: "Visuels", key: "photos", label: "Photos (logo, couverture, lieu, réalisations)", hint: "Photos réelles fournies par le client." },
  { group: "Liens & avis", key: "website", label: "Lien vers le nouveau site", hint: "" },
  { group: "Liens & avis", key: "reviewlink", label: "Lien de demande d'avis récupéré", hint: "Depuis la fiche (« Demander des avis ») ou via le Place ID." },
  { group: "Liens & avis", key: "nfc", label: "Plaque NFC configurée et testée", hint: "Lien d'avis encodé, test sur iPhone et Android." },
  { group: "Accompagnement", key: "advice", label: "Conseils SEO local transmis", hint: "Demander des avis régulièrement, publier des posts, ajouter des photos." },
  { group: "Accompagnement", key: "reviews", label: "Méthode de réponse aux avis expliquée", hint: "Répondre à tous les avis, positifs et négatifs." },
];

export function defaultGbpItems(): GbpItem[] {
  return GBP_DEFAULT.map((i) => ({ ...i, status: "TODO", note: "" }));
}

/** Lien officiel de dépôt d'avis Google à partir d'un Place ID. */
export function reviewLinkFromPlaceId(placeId: string): string {
  return placeId ? `https://search.google.com/local/writereview?placeid=${encodeURIComponent(placeId.trim())}` : "";
}
