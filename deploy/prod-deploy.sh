#!/bin/bash
# PROD deploy: Google-only admin (owner) - branch prod/google-admin-20261022. ASCII only. Never prints secret values.
bash <<'INNER'
set -eo pipefail
SHA=${SHA:?SHA required}; REPO=/root/gallopx-src; NAME=gallopx; OLDIMG_EXPECT=gallopx-intelligence:prod-70533dd
TS=$(date -u +%Y%m%d-%H%M%S); BK=/root/backups/prod-$TS; mkdir -p "$BK"; chmod 700 "$BK"
NEWIMG=gallopx-intelligence:prod-$SHA; ENVDIR=/root/gallopx-env; mkdir -p "$ENVDIR"; chmod 700 "$ENVDIR"
echo "== backup $BK"
docker inspect "$NAME" > "$BK/inspect.json"; chmod 600 "$BK/inspect.json"
OLDIMG=$(docker inspect -f '{{.Config.Image}}' "$NAME"); echo "$OLDIMG" > "$BK/image.txt"; echo "old image: $OLDIMG (expected $OLDIMG_EXPECT)"
docker inspect -f '{{range .Config.Env}}{{println .}}{{end}}' "$NAME" | grep -vE '^(PATH|HOSTNAME|HOME|NODE_VERSION|YARN_VERSION|NODE_ENV|PORT)=' | grep -v '^$' > "$BK/env.from-inspect"; chmod 600 "$BK/env.from-inspect"
SRCENV=$(ls -t $ENVDIR/prod.env* 2>/dev/null | head -1 || true)
[ -n "$SRCENV" ] && { cp "$SRCENV" "$BK/env.file-copy"; chmod 600 "$BK/env.file-copy"; echo "prod env file also backed up: $SRCENV"; }
BAD=$(grep -cvE '^[A-Za-z_][A-Za-z0-9_]*=' "$BK/env.from-inspect" || true); [ "$BAD" = 0 ] || { echo "ABORT: $BAD multi-line env lines, nothing changed"; exit 1; }
echo "env vars in container: $(wc -l < "$BK/env.from-inspect")"
DST=$ENVDIR/prod.env.$SHA; cp "$BK/env.from-inspect" "$DST"; chmod 600 "$DST"
sed -i -E '/^(GALLOPX_)?ADMIN_(PASSWORD|EMAIL)=/d' "$DST"
echo "ADMIN_PASSWORD/ADMIN_EMAIL lines in new env (0 expected): $(grep -cE '^(GALLOPX_)?ADMIN_(PASSWORD|EMAIL)=' "$DST" || true)"
echo "ADMIN_COOKIE_SAMESITE kept: $(grep -c '^ADMIN_COOKIE_SAMESITE=' "$DST" || true)"
VOLS=$(docker inspect -f '{{range .Mounts}}-v {{.Source}}:{{.Destination}}{{if not .RW}}:ro{{end}} {{end}}' "$NAME")
RESTART=$(docker inspect -f '{{.HostConfig.RestartPolicy.Name}}' "$NAME"); [ -z "$RESTART" -o "$RESTART" = "no" ] && RESTART=unless-stopped
echo "volumes: $VOLS"; echo "restart: $RESTART"
printf 'docker rm -f %s; docker run -d --name %s --memory 1g --cpus 1.5 --restart %s -p 127.0.0.1:3000:3000 %s --env-file %s %s\n' "$NAME" "$NAME" "$RESTART" "$VOLS" "${SRCENV:-$BK/env.from-inspect}" "$OLDIMG" > "$BK/rollback.sh"
OLDJS=$(curl -s https://gallopxapp.com/ | grep -o 'assets/index-[^"]*\.js' | head -1); echo "old js: $OLDJS"
echo "== build $SHA"
export GIT_SSH_COMMAND="ssh -i /root/.ssh/gallopx_deploy -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new"
cd $REPO && git fetch -q origin prod/google-admin-20261022 && git checkout -qf $SHA && git log -1 --oneline
docker build -q --build-arg VITE_ADSENSE_CLIENT_ID= -t "$NEWIMG" . >/dev/null && echo "built $NEWIMG"
echo "== swap (old image kept, never deleted)"
docker stop "$NAME" >/dev/null; docker rm "$NAME" >/dev/null
docker run -d --name "$NAME" --memory 1g --cpus 1.5 --restart "$RESTART" -p 127.0.0.1:3000:3000 $VOLS --env-file "$DST" "$NEWIMG" >/dev/null
CDIR=$(grep -ho 'proxy_cache_path[[:space:]]\+[^[:space:];]\+' /etc/nginx/conf.d/gallopx-microcache.conf 2>/dev/null | awk '{print $2}' | head -1)
if [ -n "$CDIR" ] && [ -d "$CDIR" ] && [ "$CDIR" != "/" ]; then find "$CDIR" -mindepth 1 -delete; echo "microcache purged: $CDIR"; else echo "microcache dir not found (skipped)"; fi
for i in $(seq 1 30); do [ "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3000/api/health)" = 200 ] && break; sleep 2; done
echo "== verify"
docker ps --filter name=^/gallopx$ --format '{{.Names}} {{.Image}} {{.Status}}'
echo "limits: $(docker inspect -f '{{.HostConfig.Memory}} {{.HostConfig.NanoCpus}}' $NAME)"
docker logs --tail 10 "$NAME" 2>&1 | grep -viE 'key|secret|token|password' || true
echo "health local: $(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3000/api/health)"
echo "health public: $(curl -s -o /dev/null -w '%{http_code}' https://gallopxapp.com/api/health)"
NEWJS=$(curl -s -H 'Cache-Control: no-cache' https://gallopxapp.com/ | grep -o 'assets/index-[^"]*\.js' | head -1)
echo "new js: $NEWJS $([ -n "$NEWJS" ] && [ "$NEWJS" != "$OLDJS" ] && echo CHANGED || echo NOT-CHANGED)"
echo "POST /api/auth/admin-login (404 expected): $(curl -s -o /dev/null -w '%{http_code}' -X POST -H 'Content-Type: application/json' -d '{}' https://gallopxapp.com/api/auth/admin-login)"
echo "admin-session anon (ok:false expected): $(curl -s https://gallopxapp.com/api/auth/admin-session)"
echo "google auth config init.json: $(curl -s -o /dev/null -w '%{http_code}' https://gallopx-auth-host.firebaseapp.com/__/firebase/init.json)"
echo "google auth handler: $(curl -s -o /dev/null -w '%{http_code}' https://gallopx-auth-host.firebaseapp.com/__/auth/handler)"
echo "www: $(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' https://www.gallopxapp.com/)"
echo "ROLLBACK: bash $BK/rollback.sh"
echo "ROLLBACK one-liner: $(cat $BK/rollback.sh)"
INNER
