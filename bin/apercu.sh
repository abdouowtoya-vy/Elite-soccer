#!/usr/bin/env bash
# =====================================================================
# ELITE SOCCER — Aperçu local (sur cet ordinateur uniquement)
#
# Usage :   bash ~/Projects/elite-soccer/bin/apercu.sh
# Puis ouvrir http://localhost:8000 dans le navigateur.
# Arrêt :   Ctrl + C dans ce terminal.
#
# Au premier lancement, crée une base de données de test dans
# ~/Projects/elite-soccer-apercu/ et un compte admin (mot de passe affiché).
# =====================================================================
set -euo pipefail

PROJET="$(cd "$(dirname "$0")/.." && pwd)"
APERCU="$HOME/Projects/elite-soccer-apercu"
DATA="$APERCU/data"
SOCK="$APERCU/mysql.sock"
PORT_DB=3307
PORT_WEB=8000

mkdir -p "$APERCU"

# --- Configuration locale (si absente) --------------------------------
if [ ! -f "$PROJET/config/config.php" ]; then
    sed -e "s/'port'     => 3306/'port'     => $PORT_DB/" \
        -e "s/'user'     => 'elite_soccer'/'user'     => 'elite'/" \
        -e "s/'CHANGER_MOI'/'apercu'/" \
        "$PROJET/config/config.example.php" > "$PROJET/config/config.php"
    echo "→ config/config.php créé pour l'aperçu."
fi

# --- Base de données ---------------------------------------------------
NOUVELLE=0
if [ ! -d "$DATA/mysql" ]; then
    echo "→ Création de la base de test…"
    mariadb-install-db --no-defaults --datadir="$DATA" --auth-root-authentication-method=normal >/dev/null
    NOUVELLE=1
fi

if [ ! -S "$SOCK" ] || ! mariadb --no-defaults -S "$SOCK" -u root -e "SELECT 1" >/dev/null 2>&1; then
    rm -f "$SOCK"
    mariadbd --no-defaults --datadir="$DATA" --socket="$SOCK" --port=$PORT_DB \
             --bind-address=127.0.0.1 --pid-file="$APERCU/mysql.pid" \
             --log-error="$APERCU/mysql.log" &
    DB_PID=$!
    for _ in $(seq 1 40); do [ -S "$SOCK" ] && break; sleep 0.5; done
fi

# Arrêter la base quand on quitte l'aperçu.
arreter() {
    echo; echo "→ Arrêt de l'aperçu…"
    [ -n "${DB_PID:-}" ] && kill "$DB_PID" 2>/dev/null || true
}
trap arreter EXIT

if [ "$NOUVELLE" = 1 ]; then
    mariadb --no-defaults -S "$SOCK" -u root -e "
        CREATE DATABASE elite_soccer CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
        CREATE USER 'elite'@'127.0.0.1' IDENTIFIED BY 'apercu';
        GRANT ALL ON elite_soccer.* TO 'elite'@'127.0.0.1';"
    mariadb --no-defaults -S "$SOCK" -u root elite_soccer < "$PROJET/database/schema.sql"

    MDP="$(head -c 12 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 12)"
    printf '%s\n%s\n' "$MDP" "$MDP" | php "$PROJET/bin/create_admin.php" admin >/dev/null
    printf 'Identifiant : admin\nMot de passe : %s\n' "$MDP" > "$APERCU/admin.txt"
fi

echo
echo "================================================================"
echo "  ELITE SOCCER — aperçu démarré"
echo "  Site public : http://localhost:$PORT_WEB"
echo "  Admin       : http://localhost:$PORT_WEB/admin/"
sed 's/^/  /' "$APERCU/admin.txt"
echo "  (Ctrl + C pour arrêter)"
echo "================================================================"
echo

cd "$PROJET/public"
php -S "localhost:$PORT_WEB"
