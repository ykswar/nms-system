#!/bin/sh
set -eu
cd "$(dirname "$0")"
umask 077
if [ ! -e .env ]; then
  admin=$(openssl rand -hex 16)
  db=$(openssl rand -hex 24)
  (set -C; printf 'ADMIN_PASSWORD=%s\nDB_PASSWORD=%s\n' "$admin" "$db" > .env)
  echo 'Password admin dibuat di .env. Simpan secara pribadi.'
fi
docker compose up -d --build
echo 'Buka http://127.0.0.1:8080 dengan akun admin.'
