#!/usr/bin/env bash
#
# Réinitialise la 2FA d'un compte en production, via le conteneur PostgreSQL.
# Désactive la 2FA, supprime le secret TOTP et les codes de secours, puis
# incrémente session_version pour invalider les sessions en attente.
#
# Usage (sur le serveur, dans le répertoire du compose de prod) :
#   ./scripts/reset-2fa.sh email@exemple.fr
#
# Variables optionnelles :
#   COMPOSE_FILE         chemin du compose (défaut: docker-compose.prod.yml)
#   COMPOSE_PROJECT_DIR  répertoire du compose (défaut: répertoire courant)

set -euo pipefail

EMAIL="${1:-}"

if [[ -z "$EMAIL" ]]; then
    echo "Usage : $0 email@exemple.fr" >&2
    exit 1
fi

COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.prod.yml}"
COMPOSE_PROJECT_DIR="${COMPOSE_PROJECT_DIR:-.}"

cd "$COMPOSE_PROJECT_DIR"

docker compose -f "$COMPOSE_FILE" exec -T -e RESET_EMAIL="$EMAIL" db sh -lc \
    'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 -v email="$RESET_EMAIL"' <<'SQL'
SELECT set_config('airgap.reset_email', :'email', false);

DO $$
DECLARE
    target_id uuid;
    deleted integer := 0;
BEGIN
    SELECT id INTO target_id
    FROM users
    WHERE lower(email) = lower(current_setting('airgap.reset_email'));

    IF target_id IS NULL THEN
        RAISE EXCEPTION 'Utilisateur introuvable pour %', current_setting('airgap.reset_email');
    END IF;

    UPDATE users
    SET two_factor_enabled = false,
        two_factor_secret = NULL,
        session_version = session_version + 1,
        "updatedAt" = now()
    WHERE id = target_id;

    IF to_regclass('public."twoFactorRecoveryCodes"') IS NOT NULL THEN
        EXECUTE format('DELETE FROM "twoFactorRecoveryCodes" WHERE "userId" = %L', target_id);
        GET DIAGNOSTICS deleted = ROW_COUNT;
    ELSE
        RAISE NOTICE 'Table "twoFactorRecoveryCodes" absente : migration 0011 non appliquée.';
    END IF;

    RAISE NOTICE '2FA réinitialisée pour % (% code(s) de secours supprimé(s)).',
        current_setting('airgap.reset_email'), deleted;
END
$$;
SQL

echo "Terminé. Déconnectez-vous puis reconnectez-vous pour repartir sur une session propre."
