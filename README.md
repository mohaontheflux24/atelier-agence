# Atelier — outil interne de production et de gestion d'agence web

Outil **interne** pour créer et vendre des sites professionnels à des commerces, artisans, indépendants et PME.
Le client ne crée jamais son site : il reçoit seulement des liens dédiés (formulaire de collecte, aperçu privé,
page d'offres). Il n'a accès à aucun outil interne.

## Démarrage

```bash
npm install --ignore-scripts   # --ignore-scripts : compatible avec les anciens macOS
cp .env.example .env           # puis renseigner AUTH_SECRET, ADMIN_PASSWORD (10+ caractères)
npx prisma db push             # crée la base SQLite (prisma/dev.db)
npm run dev                    # http://localhost:3000
```

Au premier démarrage, le compte admin, les packs 199/299/499/sur mesure, les options, les produits NFC,
les abonnements et les 17 templates sont créés automatiquement (`src/instrumentation.ts`).
Sur Mac, `demarrer.command` fait tout cela en double-clic. Node.js 20 minimum.

```bash
```

Vérifications : `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`.

## Stack et architecture

- **Next.js 15 (App Router) + TypeScript + Tailwind 4**, server actions validées par **zod**.
- **Prisma** (SQLite en local, passer `provider = "postgresql"` en production). Montants en **centimes** (calculs exacts).
- **Auth** : compte admin, mot de passe bcrypt, session JWT signée (cookie httpOnly), middleware qui protège tout
  sauf `/login`, `/f/*` (collecte), `/p/*` (aperçu), `/offres`, `/api/public/*`, `/api/files/*`. Chaque action
  revérifie la session (défense en profondeur). Limitation simple des tentatives de connexion.
- **Sites générés** : document JSON structuré (`SiteDoc` : thème, pages, sections typées avec variantes) rendu en
  HTML statique autonome par `src/lib/site/render.ts` (éditeur, aperçu client, export, déploiement).
  19 types de sections, 8 styles, directions artistiques par secteur (`src/lib/site/presets.ts`).
- **Modifications ciblées** (`src/lib/site/patch.ts`) : l'IA renvoie des opérations sur des chemins précis
  (`theme/colors/primary`, `pages/home/sections/<id>/props/title`…), validées avant application :
  ce qui n'est pas demandé n'est jamais touché, un résultat invalide est rejeté sans modifier le site.

```
src/lib/        pricing.ts · revisions.ts (quota) · site/ (schéma, rendu, générateur, patch) · ai/claude.ts
                images/provider.ts · deploy/vercel.ts · pdf/quote.ts · intake/questions.ts · seo/audit.ts · gbp.ts
src/app/(admin) dashboard, projets, clients, créateur, templates, packs, options, devis, seo, nfc, domaines,
                maintenance, facturation, paramètres
src/app/f, /p, /offres   pages client (collecte, aperçu/validation, grille tarifaire)
```

## Variables d'environnement

| Variable | Rôle |
|---|---|
| `DATABASE_URL`, `AUTH_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Base, sessions, compte admin (obligatoires) |
| `APP_URL` | URL publique de l'outil (liens clients, réception des formulaires des sites) |
| `ANTHROPIC_API_KEY` (`ANTHROPIC_MODEL`, défaut `claude-opus-5-5`) | Génération et édition IA des sites, analyse SEO |
| `OPENAI_API_KEY` (`IMAGE_PROVIDER=openai`) | Génération / retouche d'images (gpt-image-1) |
| `VERCEL_TOKEN` (`VERCEL_TEAM_ID`) | Publication des sites et domaines personnalisés |
| `STORAGE_DIR` | Dossier des fichiers (défaut `./storage`) |

Aucun secret n'est stocké dans le code ni affiché dans l'interface (Paramètres → Intégrations montre seulement l'état).

## État des fonctionnalités

### Terminé et testé (tests unitaires + parcours navigateur complet)
- Dashboard (CA encaissé, récurrent, projets, sites publiés, validations, modifications, devis, options vendues,
  graphiques, activité, derniers clients/projets) — données réelles.
- Clients : création, modification, suppression, recherche, filtres, fiche avec projets, devis, historique, total.
- Projets : assistant en 8 étapes, tableau + Kanban (glisser-déposer), 14 statuts, tâches, notes, échéances.
- Packs Starter 199 € / Business 299 € (mis en avant) / Premium 499 € / Sur mesure — contenus et prix modifiables ;
  comparateur (interne et page publique `/offres`) avec matrice rédigée et modifiable, sans comparaison trompeuse.
- Options : catalogue complet (unique / mensuel / annuel, unités, réorganisation, activation), carte
  « Pack visibilité Google + NFC » (+100 €) avec illustration et bouton « Ajouter au projet ».
- Calcul en temps réel (pack, options, quantités, remises sur l'unique seulement, TVA, récurrent séparé) ;
  vérifié : Starter + 30 + 40 + 80 = 349 € ; Business + Google/NFC = 399 €.
- Devis : numérotation, snapshot, PDF (logo, client, détail, conditions, règles de modifications, validité),
  copie conservée, statuts qui font avancer le projet.
- Modifications : quota par pack (1/3/5), classement simple / travail important / bug (hors quota),
  facturation automatique au-delà, prix personnalisé, refus motivé visible du client, client informé.
- Collecte client : lien sécurisé, questions adaptées au secteur, upload logo/photos mobile, import automatique.
- Aperçu privé client : rendu ordinateur/tablette/mobile, demandes de correction, suivi, validation.
- Créateur & éditeur : génération structurée, templates (17 intégrés, favoris, duplication, création, édition),
  aperçu multi-appareils, sélection au clic dans l'aperçu, édition manuelle (pages, sections, thème, infos,
  images, SEO par page), sauvegarde automatique, annuler/rétablir, versions et restauration, enregistrement
  comme template.
- SEO : audit automatique (Optimisé / À améliorer / Non configuré), Schema.org, sitemap, robots, Open Graph.
- Google Business Profile : checklist interne (fait / attente client / sans objet), lien d'avis depuis le Place ID.
- NFC : catalogue, commandes liées client/projet, personnalisation, lien, test, préparation, expédition, livraison,
  frais, ajout au devis.
- Maintenance : formules, abonnements, encaissement manuel des échéances, MRR.
- Facturation : paiements (acompte, solde…), factures depuis devis (PDF), impayés, dépenses, marge, exports CSV.
- Export du site en ZIP (HTML statique prêt à héberger) ; réception des formulaires des sites (anti-spam, limite).

### Implémenté mais NON testé faute de clé API dans cet environnement
- **Génération et édition IA** (Claude) : code complet (prompts, validation, correction automatique, repli
  serveur en cas de refus, gestion d'erreurs). Sans clé, l'interface l'indique et propose le générateur structuré.
- **Génération d'images** (OpenAI gpt-image-1) : aucune image n'est simulée ; sans clé, erreur explicite.
- **Publication Vercel et domaines** : appels API réels ; le site n'est marqué « publié » qu'après lecture du statut
  `READY` sur l'API. Sans `VERCEL_TOKEN`, la publication est refusée avec un message (testé) et l'export ZIP reste
  disponible.

### Limites connues / à faire
- **Générateur structuré (sans IA)** : textes plus génériques que l'IA ; il n'invente ni avis, ni chiffres.
- **Stripe** : architecture prévue (champ d'abonnement), aucun paiement automatique activé.
- **Google Business Profile** : pas de connexion à l'API Google — workflow manuel avec l'accès gestionnaire du client.
- **Hébergement de l'outil** : le stockage de fichiers est local ; pour un hébergement serverless, brancher un
  stockage objet (S3, Vercel Blob) derrière `src/lib/storage.ts` et utiliser PostgreSQL.
- Emails non envoyés automatiquement (liens à copier ou `mailto:` préremplis).
- Les images téléversées sont servies sans session via des noms aléatoires non devinables (nécessaire aux aperçus
  clients) ; les PDF et rendus internes exigent la session.
