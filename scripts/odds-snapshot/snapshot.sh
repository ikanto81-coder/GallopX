#!/bin/bash
# GallopX pre-race odds recorder. Modes: snapshot (default) | results [YYYYMMDD] | backfill <days>
# Saves: data/YYYY-MM-DD/HHMM.json.gz (program ganyan+AGF per horse, timestamped), results/YYYYMMDD-S.html.gz, archive/YYYYMMDD-S.html.gz
export TZ=Europe/Istanbul
B=/root/gallopx-odds; LOG=$B/snapshot.log; UA='Mozilla/5.0 (compatible; GallopX-odds/1.0; +https://gallopxapp.com)'
T=https://www.tjk.org/TR/YarisSever/Info
log(){ echo "$(date '+%F %T') $*" >> $LOG; }
# size cap 5MB
[ -f $LOG ] && [ $(stat -c%s $LOG) -gt 5242880 ] && tail -c 1048576 $LOG > $LOG.tmp && mv $LOG.tmp $LOG
FREE=$(df -Pk $B | awk 'NR==2{print $4}'); if [ "${FREE:-0}" -lt 2097152 ]; then log "STOP: disk <2G free"; exit 0; fi
find $B/data -mindepth 1 -maxdepth 1 -type d -mtime +120 -exec rm -rf {} + 2>/dev/null
LAST_CODE=000; STOP429=0
get(){ # url out ; TUR 11: 429/403 never retried; network error (000) / 5xx at most 1 retry (2 attempts); other codes no retry.
  # A 429 sets STOP429=1 and the caller stops the whole round (remaining tabs/cities are not requested).
  local a code
  for a in 1 2; do
    code=$(curl -sS --connect-timeout 10 -m 30 -A "$UA" -H 'Accept-Language: tr-TR' -o "$2" -w '%{http_code}' "$1" 2>>$LOG)
    LAST_CODE=${code:-000}
    if [ "$LAST_CODE" = 200 ] && [ -s "$2" ]; then sleep $((2 + RANDOM % 2)); return 0; fi
    if [ "$LAST_CODE" = 429 ]; then STOP429=1; : > "$TMP/stop429"; log "429 $1 (no retry, round stopped)"; return 1; fi
    if [ "$LAST_CODE" = 403 ]; then log "403 $1 (no retry)"; return 1; fi
    case "$LAST_CODE" in
      000|5??) ;;
      *) log "HTTP $LAST_CODE $1 (no retry)"; return 1 ;;
    esac
    log "retry $a HTTP $LAST_CODE $1"
    [ $a -lt 2 ] && sleep 5
  done
  return 1
}
TMP=$(mktemp -d); trap 'rm -rf $TMP' EXIT
MODE=${1:-snapshot}
if [ "$MODE" = snapshot ]; then
  D=$(date +%d%%2F%m%%2F%Y); DAY=$(date +%F); HM=$(date +%H%M); TS=$(date -Iseconds)
  get "$T/Page/GunlukYarisProgrami?QueryParameter_Tarih=$D&Era=today" $TMP/main.html || { log "main fetch failed"; exit 1; }
  python3 $B/parse.py tabs $TMP/main.html | awk -F'\t' '$4=="TR" || $4=="GB" || $4=="US"' > $TMP/tabs
  mkdir -p $B/data/$DAY; cp $TMP/tabs $B/data/$DAY/tabs.tsv
  echo '[]' > $TMP/all.json
  while IFS=$'\t' read -r S N H C; do
    get "https://www.tjk.org$H" $TMP/c$S.html || { log "city $S failed"; [ "$STOP429" = 1 ] && { log "429: snapshot round stopped"; break; }; continue; }
    python3 $B/parse.py program $TMP/c$S.html "$S" "$N" "$C" > $TMP/c$S.json || continue
    python3 -c "import json,sys;a=json.load(open('$TMP/all.json'));a+=json.load(open('$TMP/c$S.json'));json.dump(a,open('$TMP/all.json','w'),ensure_ascii=False)"
  done < $TMP/tabs
  mkdir -p $B/data/$DAY
  python3 -c "import json;r=json.load(open('$TMP/all.json'));print(json.dumps({'capturedAt':'$TS','date':'$DAY','source':'tjk.org GunlukYarisProgrami (Gny + AGFORAN)','races':r},ensure_ascii=False))" | gzip -9 > $B/data/$DAY/$HM.json.gz
  log "snapshot $DAY/$HM races=$(python3 -c "import json;print(len(json.load(open('$TMP/all.json'))))")"
  echo $B/data/$DAY/$HM.json.gz
elif [ "$MODE" = results ] || [ "$MODE" = backfill ]; then
  if [ "$MODE" = results ]; then DAYS=0; OUT=$B/results; else DAYS=${2:-0}; OUT=$B/archive; fi
  mkdir -p $OUT; declare -A NM=([1]=Adana [2]=Izmir [3]=Istanbul [4]=Bursa [5]=Ankara [6]=Sanliurfa [7]=Elazig [8]=Diyarbakir [9]=Kocaeli [10]=Antalya)
  START=$([ "$MODE" = results ] && echo 0 || echo 1)
  for i in $(seq $START $DAYS); do d=$(date -d "-$i day" +%d%%2F%m%%2F%Y); f=$(date -d "-$i day" +%Y%m%d)
    for s in $(seq 1 10); do [ -s $OUT/$f-$s.html.gz ] && continue
      if get "$T/Sehir/GunlukYarisSonuclari?SehirId=$s&QueryParameter_Tarih=$d&SehirAdi=${NM[$s]}&Era=past" $TMP/r.html && grep -q 'races-panes' $TMP/r.html; then gzip -9c $TMP/r.html > $OUT/$f-$s.html.gz; fi
      [ -e "$TMP/stop429" ] && { log "429: $MODE round stopped"; exit 1; }
    done
    # YD (GB/US) results for days we recorded tabs (sehir ids change daily)
    TABF=$B/data/$(date -d "-$i day" +%F)/tabs.tsv
    [ -s "$TABF" ] && awk -F'\t' '$4=="GB"||$4=="US"' "$TABF" | while IFS=$'\t' read -r S N H C; do [ -s $OUT/$f-$S.html.gz ] && continue
      NE=$(python3 -c "import urllib.parse,sys;print(urllib.parse.quote(sys.argv[1]))" "$N")
      if get "$T/Sehir/GunlukYarisSonuclari?SehirId=$S&QueryParameter_Tarih=$d&SehirAdi=$NE&Era=past" $TMP/r.html && grep -q 'races-panes' $TMP/r.html; then gzip -9c $TMP/r.html > $OUT/$f-$S.html.gz; echo "$S	$C" >> $OUT/$f.countries; fi
      [ -e "$TMP/stop429" ] && { log "429: $MODE round stopped"; exit 1; }
    done
    [ -e "$TMP/stop429" ] && { log "429: $MODE round stopped"; exit 1; }
  done; log "$MODE done days=$DAYS files=$(ls $OUT | wc -l)"
fi
