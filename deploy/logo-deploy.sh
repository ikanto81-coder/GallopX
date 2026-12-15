#!/bin/bash
# PROD deploy: Ismail Bey's 2026-11-18 logo (favicons + cache-bust). ASCII only. Never prints secret values.
# Does not change SALES_ENABLED=false, Firebase/gallopx-auth-host, sounds, or in-site header logo.
set -eo pipefail
SHA=${SHA:?SHA required}; BR=prod/logo-20261118; REPO=/root/gallopx-src; NAME=gallopx
OLDIMG=gallopx-intelligence:prod-11d3eb6; SRCENV=/root/gallopx-env/prod.env.11d3eb6
TS=$(date -u +%Y%m%d-%H%M%S); BK=/root/backups/prod-$TS; mkdir -p "$BK"; chmod 700 "$BK"
NEWIMG=gallopx-intelligence:prod-$SHA; DST=/root/gallopx-env/prod.env.$SHA
echo "== backup $BK"
docker inspect "$NAME" > "$BK/inspect.json"; cp "$SRCENV" "$BK/env"; cp /root/gallopx-data/preorders.json "$BK/preorders.json" 2>/dev/null || true; chmod 600 "$BK"/*
PRE_N=$(python3 -c "import json;print(len(json.load(open('/root/gallopx-data/preorders.json'))))" 2>/dev/null || echo NA); echo "preorders before: $PRE_N"
echo "running image: $(docker inspect -f '{{.Config.Image}}' $NAME)"
echo "AGF_SNAPSHOT_DIR under /data: $(grep -c '^AGF_SNAPSHOT_DIR=/data' $SRCENV || true)"
VOLS=$(docker inspect -f '{{range .Mounts}}-v {{.Source}}:{{.Destination}}{{if not .RW}}:ro{{end}} {{end}}' "$NAME")
RESTART=$(docker inspect -f '{{.HostConfig.RestartPolicy.Name}}' "$NAME"); [ -z "$RESTART" -o "$RESTART" = "no" ] && RESTART=unless-stopped
echo "docker rm -f $NAME; docker run -d --name $NAME --memory 1g --cpus 1.5 --restart $RESTART -p 127.0.0.1:3000:3000 $VOLS --env-file $SRCENV $OLDIMG" > "$BK/rollback.sh"; chmod 700 "$BK/rollback.sh"
OLDJS=$(curl -s https://gallopxapp.com/ | grep -o 'assets/index-[^"]*\.js' | head -1); echo "old js: $OLDJS"
# Copy prod env under a new name; force SALES_ENABLED=false. Do not edit SRCENV.
grep -v '^SALES_ENABLED=' "$SRCENV" > "$DST"; echo SALES_ENABLED=false >> "$DST"; chmod 600 "$DST"
echo "== build $SHA (skip if image already present)"
export GIT_SSH_COMMAND="ssh -i /root/.ssh/gallopx_deploy -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new"
cd $REPO && git fetch -q origin $BR && git checkout -qf $SHA && git log -1 --oneline
if docker image inspect "$NEWIMG" >/dev/null 2>&1; then
  echo "image already built: $NEWIMG"
else
  docker build -q --build-arg VITE_ADSENSE_CLIENT_ID= --build-arg VITE_ADSENSE_SLOT_BANNER= --build-arg VITE_ADSENSE_SLOT_INLINE= --build-arg VITE_GROWTH_MODE=0 --build-arg VITE_FIREBASE_AUTH_DOMAIN= -t "$NEWIMG" . >/dev/null && echo "built $NEWIMG"
fi
echo "== swap (old image kept)"
docker stop "$NAME" >/dev/null; docker rm "$NAME" >/dev/null
docker run -d --name "$NAME" --memory 1g --cpus 1.5 --restart "$RESTART" -p 127.0.0.1:3000:3000 $VOLS --env-file "$DST" "$NEWIMG" >/dev/null
CDIR=$(grep -ho 'proxy_cache_path[[:space:]]\+[^[:space:];]\+' /etc/nginx/conf.d/gallopx-microcache.conf 2>/dev/null | awk '{print $2}' | head -1)
if [ -z "$CDIR" ]; then
  CDIR=/var/cache/nginx/gallopx_micro
fi
if [ -n "$CDIR" ] && [ -d "$CDIR" ] && [ "$CDIR" != "/" ]; then find "$CDIR" -mindepth 1 -delete; echo "microcache purged: $CDIR"; else echo "microcache dir not found"; fi
HEALTH=0
for i in $(seq 1 40); do
  if [ "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3000/api/health)" = 200 ]; then HEALTH=1; break; fi
  sleep 2
done
if [ "$HEALTH" != 1 ]; then
  echo "HEALTH FAILED — rolling back via $BK/rollback.sh"
  bash "$BK/rollback.sh" || true
  echo ROLLBACK-DONE
  exit 1
fi
docker ps --filter name=^/gallopx$ --format '{{.Names}} {{.Image}} {{.Status}}'
echo "limits: $(docker inspect -f '{{.HostConfig.Memory}} {{.HostConfig.NanoCpus}} {{.HostConfig.RestartPolicy.Name}}' $NAME)"
NEWJS=$(curl -s https://gallopxapp.com/ | grep -o 'assets/index-[^"]*\.js' | head -1); echo "new js: $NEWJS"
POST_N=$(python3 -c "import json;print(len(json.load(open('/root/gallopx-data/preorders.json'))))" 2>/dev/null || echo NA); echo "preorders after: $POST_N"
echo "SALES_ENABLED in container: $(docker exec $NAME printenv SALES_ENABLED)"
echo "/ $(curl -s -o /dev/null -w %{http_code} https://gallopxapp.com/)"
for ep in /api/billing/checkout /api/billing/polar/checkout /api/billing/iyzico/checkout /api/billing/paytr/token; do
  echo "$ep $(curl -s -o /tmp/gx-co.json -w %{http_code} -X POST -H 'Content-Type: application/json' -d '{}' https://gallopxapp.com$ep) $(grep -o 'sales_closed' /tmp/gx-co.json | head -1)"
done
# favicon cache-bust + hashes
echo "index favicon refs:"
curl -s https://gallopxapp.com/ | grep -oE 'href="[^"]*favicon[^"]*"|href="[^"]*apple-touch[^"]*"|href="[^"]*manifest[^"]*"' || true
for path in /favicon.ico /favicon-16x16.png /favicon-32x32.png /apple-touch-icon.png /android-chrome-192x192.png /android-chrome-512x512.png /brand/favicon.svg /brand/icon-192.png /brand/app-icon-512.png /manifest.webmanifest; do
  echo -n "$path "
  curl -sS -D - -o /tmp/gx-fav.bin -w "http:%{http_code} size:%{size_download} type:%{content_type}\n" "https://gallopxapp.com$path" | awk 'BEGIN{IGNORECASE=1} /^HTTP\//||/^content-type:/||/^cache-control:/||/^etag:/||/^last-modified:/||/^HTTP/' | head -8
  sha256sum /tmp/gx-fav.bin | awk '{print "  sha256="$1}'
done
echo "ROLLBACK: bash $BK/rollback.sh"
echo DEPLOY-DONE
