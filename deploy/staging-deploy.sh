#!/bin/bash
# STAGING deploy a21af68 - ikanto81@gmail.com = admin + Premium (kodda varsay-lan + env ADMIN_GOOGLE_EMAILS). Prod'a dokunmaz.
bash <<'INNER'
set -eo pipefail
SHA=${SHA:-a2a9106}; REPO=/root/gallopx-src; ENVDIR=/root/gallopx-env
SRC=$(ls -t $ENVDIR/staging.env.* 2>/dev/null | grep -v "staging.env.$SHA$" | head -1); DST=$ENVDIR/staging.env.$SHA; echo "env kaynag-: $SRC"
docker ps -a --filter name=gallopx --format '{{.Names}} {{.Image}} {{.Status}}'
[ -s "$SRC" ] || { echo "HATA: $SRC yok"; ls -la $ENVDIR; exit 1; }
cp "$SRC" "$DST"; chmod 600 "$DST"
# ADMIN_GOOGLE_EMAILS sat-r-n- idempotent garanti et (deger yazd-r-lmaz)
[ -n "$(tail -c1 "$DST")" ] && echo >> "$DST"
if grep -q '^ADMIN_GOOGLE_EMAILS=' "$DST"; then
  grep '^ADMIN_GOOGLE_EMAILS=' "$DST" | grep -qi 'ikanto81@gmail.com' || sed -i '/^ADMIN_GOOGLE_EMAILS=/ s/$/,ikanto81@gmail.com/' "$DST"
else echo 'ADMIN_GOOGLE_EMAILS=ikanto81@gmail.com' >> "$DST"; fi
echo "ADMIN_GOOGLE_EMAILS sat-r say-s-: $(grep -c '^ADMIN_GOOGLE_EMAILS=' "$DST") / ikanto81 iceriyor: $(grep '^ADMIN_GOOGLE_EMAILS=' "$DST" | grep -ci 'ikanto81@gmail.com')"
# Password admin removed: drop ADMIN_PASSWORD/ADMIN_EMAIL (+GALLOPX_ aliases) from the NEW env copy only; $SRC stays as backup
sed -i -E '/^(GALLOPX_)?ADMIN_(PASSWORD|EMAIL)=/d' "$DST"
echo "ADMIN_PASSWORD/ADMIN_EMAIL satir sayisi (0 beklenir): $(grep -cE '^(GALLOPX_)?ADMIN_(PASSWORD|EMAIL)=' "$DST" || true)"
# ENABLED_COUNTRIES=TR,GB,US idempotent
if grep -q '^ENABLED_COUNTRIES=' "$DST"; then sed -i 's/^ENABLED_COUNTRIES=.*/ENABLED_COUNTRIES=TR,GB,US/' "$DST"; else echo 'ENABLED_COUNTRIES=TR,GB,US' >> "$DST"; fi
echo "ENABLED_COUNTRIES: $(grep '^ENABLED_COUNTRIES=' "$DST")"
export GIT_SSH_COMMAND="ssh -i /root/.ssh/gallopx_deploy -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new"
cd $REPO && git fetch origin staging/all-20261013 && git checkout -f $SHA && git log -1 --oneline
docker build --build-arg VITE_ADSENSE_CLIENT_ID= -t gallopx-intelligence:staging-all-$SHA .
docker rm -f gallopx-staging 2>/dev/null || true
docker run -d --name gallopx-staging --memory 768m --cpus 1.0 --restart unless-stopped -p 127.0.0.1:3901:3000 \
  -v /root/gallopx-staging-data:/data --env-file "$DST" \
  gallopx-intelligence:staging-all-$SHA
sleep 20
docker ps --filter name=gallopx --format '{{.Names}} {{.Image}} {{.Status}}'
docker logs --tail 15 gallopx-staging 2>&1 | grep -viE 'key|secret|token|password' || true
for p in / /api/health /api/coupon/meta /api/geo /api/adsense-config /ads.txt /app-ads.txt /api/auth/admin-session; do echo "$p $(curl -s -o /dev/null -w '%{http_code}' https://staging.gallopxapp.com$p)"; done
echo "POST /api/auth/admin-login (404 beklenir): $(curl -s -o /dev/null -w '%{http_code}' -X POST -H 'Content-Type: application/json' -d '{}' https://staging.gallopxapp.com/api/auth/admin-login)"
echo "anonim admin-session (ok:false beklenir): $(curl -s https://staging.gallopxapp.com/api/auth/admin-session)"
JS=$(curl -s https://staging.gallopxapp.com/ | grep -oE '/assets/index-[A-Za-z0-9_-]+\.js' | head -1 || true); echo "JS $JS"
echo "(beklenen: /ads.txt 404 - AdSense kald-r-ld-; /app-ads.txt 200 b-rak-ld-)"
echo "adsense-config: $(curl -s https://staging.gallopxapp.com/api/adsense-config | grep -o '"reason":"[a-z_]*"')"
echo "JS adsbygoogle: $(curl -s https://staging.gallopxapp.com$JS | grep -c 'adsbygoogle' || true) (0 beklenir) - affiliate tag: $(curl -s https://staging.gallopxapp.com$JS | grep -c 'cairakuzey-20' || true)"
echo "CSP googlesyndication: $(curl -sI https://staging.gallopxapp.com/ | grep -ci 'googlesyndication' || true) (0 beklenir)"
echo "disclaimer JS: $(curl -s https://staging.gallopxapp.com$JS | grep -c 'bahis sirketi degildir' || true) - affiliate-config: $(curl -s -o /dev/null -w '%{http_code}' https://staging.gallopxapp.com/api/affiliate-config)"
echo "tracks ulkeler: $(curl -s https://staging.gallopxapp.com/api/data/tracks | grep -oE '"countryCode":"[A-Z]+"' | sort | uniq -c | tr '\n' ' ')"
echo "races ulkeler: $(curl -s https://staging.gallopxapp.com/api/data/races | grep -oE '"country":"[A-Z]+"' | sort | uniq -c | tr '\n' ' ')"
echo "YD notu JS: $(docker exec gallopx-staging sh -c 'grep -l "Yurt d" /app/dist/assets/*.js 2>/dev/null | wc -l')"
echo "NOTE: anonymous curl = free tier; tracks/races limited to TIER_COUNTRIES_FREE (default TR)"
echo "S-ral- Besli: $(curl -s https://staging.gallopxapp.com$JS | grep -c 'S-ral- Besli' || true)"
echo "meta id say-s- (14): $(curl -s https://staging.gallopxapp.com/api/coupon/meta | grep -o '"id":"[a-z0-9_]*"' | wc -l)"
curl -s -o /dev/null -w 'PROD %{http_code}\n' https://gallopxapp.com/
INNER
echo "BLOK BITTI (c-k-s kodu $?)"
