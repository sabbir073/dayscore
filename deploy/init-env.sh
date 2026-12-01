#!/bin/sh
# Creates deploy/.env with fresh random secrets on the server. Does nothing if the file already exists.
set -eu
cd "$(dirname "$0")"
if [ -f .env ]; then echo ".env already exists, left unchanged"; exit 0; fi
r() { openssl rand -base64 96 | tr -dc 'A-Za-z0-9' | head -c "$1"; }
PG=$(r 32)
umask 077
cat > .env <<EOF
POSTGRES_USER=dayscore
POSTGRES_DB=dayscore
POSTGRES_PASSWORD=$PG
DATABASE_URL=postgresql://dayscore:$PG@dayscore-db:5432/dayscore
JWT_SECRET=$(r 64)
ADMIN_EMAIL=admin@dayscore.app
ADMIN_PASSWORD=$(r 14)
DEMO_EMAIL=demo@dayscore.app
DEMO_PASSWORD=$(r 12)
CORS_ORIGINS=*
EOF
echo ".env created"
