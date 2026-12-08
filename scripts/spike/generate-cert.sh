#!/usr/bin/env bash
# Génère la paire clé privée RSA 4096 + certificat X.509 auto-signé utilisée
# pour enregistrer une application Enable Banking (mode « certificat généré
# par AirGap »). À lancer sur la machine de dev, jamais en production.
#
# Usage :
#   bash scripts/spike/generate-cert.sh [dossier]
#
# Défaut : .data/spike (ignoré par git). Ne jamais committer private.key.
set -euo pipefail

OUT_DIR="${1:-.data/spike}"
KEY="$OUT_DIR/private.key"
CERT="$OUT_DIR/public.crt"

mkdir -p "$OUT_DIR"

if [[ -e "$KEY" || -e "$CERT" ]]; then
    echo "Refus : $KEY ou $CERT existe déjà." >&2
    echo "Supprime-les ou choisis un autre dossier pour ne pas casser une app déjà enregistrée." >&2
    exit 1
fi

echo "Génération de la clé RSA 4096..."
openssl genrsa -out "$KEY" 4096

echo "Génération du certificat auto-signé (365 jours)..."
openssl req -new -x509 -days 365 \
    -key "$KEY" \
    -out "$CERT" \
    -subj "/C=FR/O=AirGap/CN=AirGap Sandbox"

chmod 600 "$KEY"
chmod 644 "$CERT"

KEY_HASH="$(openssl pkey -in "$KEY" -pubout | openssl sha256)"
CERT_HASH="$(openssl x509 -in "$CERT" -noout -pubkey | openssl sha256)"

if [[ "$KEY_HASH" != "$CERT_HASH" ]]; then
    echo "Erreur : la clé privée ne correspond pas au certificat." >&2
    exit 1
fi

echo
echo "Certificat créé :"
openssl x509 -in "$CERT" -noout -subject -issuer -dates
echo
echo "1. Uploader $CERT dans le control panel Enable Banking (environnement SANDBOX)."
echo "2. Récupérer l'App ID affiché après l'enregistrement."
echo "3. Lancer :"
echo "     export EB_APP_ID=\"<app-id>\""
echo "     export EB_PRIVATE_KEY_PATH=\"$KEY\""
echo "     export EB_REDIRECT_URL=\"http://localhost:3101/callback\""
echo "     npx tsx scripts/spike/enable-banking-sandbox.ts"
