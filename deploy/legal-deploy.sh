#!/bin/bash
# PROD deploy: legal account-deletion section (privacy) (SALES_ENABLED=false). ASCII only. Never prints secret values.
set -eo pipefail
SHA=${SHA:?SHA required}; BR=prod/legal-20261110; REPO=/root/gallopx-src; NAME=gallopx
OLDIMG=gallopx-intelligence:prod-548bb7f; SRCENV=/root/gallopx-env/prod.env.548bb7f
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
grep -v '^SALES_ENABLED=' "$SRCENV" > "$DST"; echo SALES_ENABLED=false >> "$DST"; chmod 600 "$DST"
echo "== build $SHA"
export GIT_SSH_COMMAND="ssh -i /root/.ssh/gallopx_deploy -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new"
cd $REPO && git fetch -q origin $BR && git checkout -qf $SHA && git log -1 --oneline
docker build -q --build-arg VITE_ADSENSE_CLIENT_ID= -t "$NEWIMG" . >/dev/null && echo "built $NEWIMG"
echo "== swap (old image kept)"
docker stop "$NAME" >/dev/null; docker rm "$NAME" >/dev/null
docker run -d --name "$NAME" --memory 1g --cpus 1.5 --restart "$RESTART" -p 127.0.0.1:3000:3000 $VOLS --env-file "$DST" "$NEWIMG" >/dev/null
CDIR=$(grep -ho 'proxy_cache_path[[:space:]]\+[^[:space:];]\+' /etc/nginx/conf.d/gallopx-microcache.conf 2>/dev/null | awk '{print $2}' | head -1)
if [ -n "$CDIR" ] && [ -d "$CDIR" ] && [ "$CDIR" != "/" ]; then find "$CDIR" -mindepth 1 -delete; echo "microcache purged: $CDIR"; else echo "microcache dir not found"; fi
for i in $(seq 1 40); do [ "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3000/api/health)" = 200 ] && break; sleep 2; done
docker ps --filter name=^/gallopx$ --format '{{.Names}} {{.Image}} {{.Status}}'
echo "limits: $(docker inspect -f '{{.HostConfig.Memory}} {{.HostConfig.NanoCpus}} {{.HostConfig.RestartPolicy.Name}}' $NAME)"
NEWJS=$(curl -s https://gallopxapp.com/ | grep -o 'assets/index-[^"]*\.js' | head -1); echo "new js: $NEWJS"
POST_N=$(python3 -c "import json;print(len(json.load(open('/root/gallopx-data/preorders.json'))))" 2>/dev/null || echo NA); echo "preorders after: $POST_N"
echo "SALES_ENABLED in container: $(docker exec $NAME printenv SALES_ENABLED)"
for u in / /gizlilik /hesap-silme; do echo "$u $(curl -s -o /dev/null -w %{http_code} https://gallopxapp.com$u)"; done
echo "ROLLBACK: bash $BK/rollback.sh"
echo DEPLOY-DONE
