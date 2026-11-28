#!/bin/bash
# Double-cliquez sur ce fichier pour lancer l'outil (Mac).
cd "$(dirname "$0")" || exit 1
echo "=== Atelier — démarrage ==="

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js n'est pas installé. La page de téléchargement va s'ouvrir : installez la version « LTS », puis relancez ce fichier."
  open "https://nodejs.org" 2>/dev/null
  read -r -p "Appuyez sur Entrée pour fermer."
  exit 1
fi

if [ ! -f .env ]; then
  echo "Première utilisation : configuration."
  cp .env.example .env
  SECRET=$(openssl rand -base64 48 | tr -d '\n/+=')
  while true; do
    read -r -s -p "Choisissez votre mot de passe administrateur (10 caractères minimum) : " PW; echo
    if [ ${#PW} -ge 10 ] && [[ "$PW" != *'"'* ]]; then break; fi
    echo "Mot de passe trop court (ou contenant un guillemet). Réessayez."
  done
  SECRET="$SECRET" PW="$PW" perl -pi -e 's/^AUTH_SECRET=""/AUTH_SECRET="$ENV{SECRET}"/; s/^ADMIN_PASSWORD=""/ADMIN_PASSWORD="$ENV{PW}"/' .env
fi

if [ ! -d node_modules ]; then
  echo "Installation des composants (quelques minutes, une seule fois)…"
  npm install || { read -r -p "Échec de l'installation. Entrée pour fermer."; exit 1; }
fi

npx prisma db push >/dev/null || { read -r -p "Échec de la base de données. Entrée pour fermer."; exit 1; }
npm run db:seed --silent

echo ""
echo "Outil prêt : http://localhost:3000"
echo "Identifiant : admin@agence.local — mot de passe : celui que vous avez choisi."
echo "Laissez cette fenêtre ouverte pendant l'utilisation (fermez-la pour arrêter l'outil)."
(sleep 8; open "http://localhost:3000" 2>/dev/null) &
npm run dev
