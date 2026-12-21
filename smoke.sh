#!/bin/sh
set -eu
base=http://127.0.0.1:8080
jar=$(mktemp)
trap 'rm -f "$jar"' EXIT
curl --retry 15 --retry-connrefused --retry-delay 2 -fsS "$base/" >/dev/null
login(){
 printf '{"Username":"%s","Password":"%s"}' "$1" "$2" | curl -fsS -c "$jar" --data-binary @- "$base/api/login" >/dev/null
}
devices(){ curl -sS -b "$jar" "$@" "$base/api/devices"; }
test "$(devices -o /dev/null -w '%{http_code}')" = 401
login viewer "$VIEWER_PASSWORD"
test "$(devices -X POST -o /dev/null -w '%{http_code}')" = 403
login admin "$ADMIN_PASSWORD"
import_csv(){ devices -H 'Content-Type: text/csv' --data-binary @example.csv; }
import_csv | grep '"added":2'
import_csv | grep '"skipped":2'
devices | grep 'edge-01'
curl -fsS -b "$jar" -X POST "$base/api/logout"
test "$(devices -o /dev/null -w '%{http_code}')" = 401
login admin "$ADMIN_PASSWORD"
devices | grep '"enabled":false'
docker compose exec -T app ping -n -c 1 127.0.0.1
