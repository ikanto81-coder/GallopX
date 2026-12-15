#!/bin/bash
# ASCII-only. Usage on VPS: run via git show (see README). Installs YD (GB/US) recorder update.
# Expects env REF (git ref the files come from). Backs up, replaces snapshot.sh+parse.py, runs once. Cron untouched.
set -e
B=/root/gallopx-odds; TS=$(date +%Y%m%d-%H%M%S); R=/root/gallopx-src; REF=${REF:-FETCH_HEAD}
[ -d $B ] || { echo "ERR: $B missing"; exit 1; }
mkdir -p $B/backup-$TS; cp -a $B/snapshot.sh $B/parse.py $B/backup-$TS/; echo "backup: $B/backup-$TS"
git -C $R show $REF:scripts/odds-snapshot/parse.py > $B/parse.py.new
git -C $R show $REF:scripts/odds-snapshot/snapshot.sh > $B/snapshot.sh.new
bash -n $B/snapshot.sh.new && python3 -m py_compile $B/parse.py.new
mv $B/parse.py.new $B/parse.py; mv $B/snapshot.sh.new $B/snapshot.sh; chmod 700 $B/snapshot.sh $B/parse.py
sha256sum $B/snapshot.sh $B/parse.py
set +e
echo "== one run =="; F=$(flock -w 120 /run/gallopx-odds.lock nice -n 15 ionice -c3 $B/snapshot.sh snapshot); echo "file: $F"
D=$(dirname "$F"); [ -s "$D/tabs.tsv" ] && { echo "tabs:"; cut -f1,2,4 "$D/tabs.tsv"; }
[ -s "$F" ] && zcat "$F" | python3 -c "
import json,sys,collections;d=json.load(sys.stdin);r=d['races'];c=collections.Counter(x.get('country') for x in r)
print('races',len(r),'countries',dict(c))
for cc in ('GB','US'):
  rs=[x for x in r if x.get('country')==cc]; hs=[h for x in rs for h in x['horses']]
  print(cc,'races',len(rs),'horses',len(hs),'ganyan',sum(1 for h in hs if h['ganyan']),'AGF',sum(1 for h in hs if h['agf'] is not None),'son6',sum(1 for h in hs if h['son6']),'jockey',sum(1 for h in hs if h['jockey']))
  for h in hs[:3]: print(' ',json.dumps(h,ensure_ascii=True))"
echo "ROLLBACK: cp $B/backup-$TS/snapshot.sh $B/backup-$TS/parse.py $B/"
