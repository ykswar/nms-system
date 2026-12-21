#!/bin/sh
# Ephemeral CI database only. The sole authorized test address is our db container.
set -eu
test "${GITHUB_ACTIONS:-}" = true
sql(){ docker compose exec -T db psql -v ON_ERROR_STOP=1 -U nms -Atqc "$1"; }
ip=$(docker compose exec -T db hostname -i | awk '{print $1}')
test -n "$ip"
sql "INSERT INTO devices(name,ip,site,vendor,tags) VALUES('ci-db','$ip','CI','','');"
NMS_TARGETS="$ip" docker compose up -d --no-deps --force-recreate app
for attempt in $(seq 1 25); do
  if test "$(sql "SELECT count(*) FROM samples WHERE state='up' AND latency>=0 AND loss=0")" = 1; then
    test "$(sql "SELECT count(*) FROM samples")" = 1
    curl -fsS http://127.0.0.1:8080/ >/dev/null
    echo "ICMP to isolated database passed"
    # Synthetic history for the chart preview, confined to the disposable CI database.
    sql "INSERT INTO samples(device,sampled,state,latency,loss,agent)
         SELECT id, date_trunc('minute',now())-i*interval '1 minute','up',12+4*sin(i/4.0)+2*cos(i/2.0),0,''
         FROM devices CROSS JOIN generate_series(1,58) AS i WHERE name='ci-db'"
    exit 0
  fi
  sleep 1
done
sql 'SELECT state,latency,loss FROM samples'
exit 1
