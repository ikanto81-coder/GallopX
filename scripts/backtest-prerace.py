#!/usr/bin/env python3
"""Değerli Sürpriz backtest on PRE-RACE snapshots (VPS recorder) joined with REAL TJK result dividends.
stdlib only. Usage: backtest-prerace.py <odds_dir=/root/gallopx-odds> <value-backtest.json>
- pre-race set: results/*.html.gz joined with the latest data/<day>/HHMM.json.gz captured >= LEAD min before post time.
- closing set:  results/ + archive/ using closing gny/AGF from the result page (bigger N, NOT pre-race).
Model weights/edge are the frozen 'live' model from src/data/value-backtest.json (trained 13–30.09.2026) → every race here is out-of-sample.
Card rule (unchanged): approve a type only if ROI>0 AND N>=50 AND pre-race odds."""
import sys, os, re, json, gzip, glob, math, random, html as H
OD = sys.argv[1] if len(sys.argv) > 1 else '/root/gallopx-odds'; VB = json.load(open(sys.argv[2]))
W, EDGE, LEAD = VB['weights']['live'], VB['edge']['live'], int(os.environ.get('LEAD_MIN', '5'))
R = 'gunluk-GunlukYarisSonuclari-'
def txt(s): return re.sub(r'\s+', ' ', H.unescape(re.sub(r'<[^>]+>', ' ', s))).strip()
def num(s):
    m = re.search(r'\d[\d.,]*', s or '');
    if not m: return None
    v = m.group(0)
    try: return float(v.replace('.', '').replace(',', '.')) if ',' in v else float(v)
    except ValueError: return None
def cell(row, k):
    m = re.search(r'<td class="' + R + k + r'"[^>]*>(.*?)</td>', row, re.S); return m.group(1) if m else ''
def parse_results(t, day, sehir):
    out = []
    for seg in re.split(r'class="race-details"', t)[1:]:
        det = txt(seg[:seg.find('<table')] if '<table' in seg else seg[:3000])[:200]
        rm = re.search(r'(\d+)\.\s*Koşu\s*(\d{1,2})[.:](\d{2})', det)
        if not rm: continue
        hs = []
        for row in re.split(r'<tr', seg)[1:]:
            if R + 'AtAdi3' not in row: continue
            no = re.search(r'\((\d+)\)', txt(cell(row, 'AtAdi3')))
            a = re.search(r'%\s*([\d,\.]+)', txt(cell(row, 'AGFORAN')))
            hs.append({'no': int(no.group(1)) if no else None, 'finish': num(txt(cell(row, 'SONUCNO'))), 'kilo': num(txt(cell(row, 'Kilo')).split(' ')[0]),
                       'age': num(txt(cell(row, 'Yas'))), 'gny': num(txt(cell(row, 'Gny'))), 'agf': num(a.group(1)) if a else None})
        div = []
        for h4 in re.findall(r'class="bahisSonucCard">\s*<h4[^>]*>(.*?)</h4>', seg, re.S):
            sp = [txt(x) for x in re.findall(r'<span[^>]*>(.*?)</span>', h4, re.S)]
            if len(sp) >= 3: div.append((re.sub(r'^\d+\.\s*', '', sp[0]), sp[1], num(sp[2].replace('₺', ''))))
        if hs and any(d[0] == 'GANYAN' for d in div): out.append({'day': day, 'sehir': sehir, 'raceNo': int(rm.group(1)), 'post': int(rm.group(2)) * 60 + int(rm.group(3)), 'horses': hs, 'div': div})
    return out
def load(dirs):
    rs, seen = [], set()
    for d in dirs:
        for f in sorted(glob.glob(os.path.join(OD, d, '*.html.gz'))):
            m = re.match(r'(\d{8})-(\d+)\.html\.gz', os.path.basename(f))
            if not m or m.group(0) in seen: continue
            seen.add(m.group(0)); rs += parse_results(gzip.open(f, 'rt', encoding='utf-8', errors='replace').read(), m.group(1), int(m.group(2)))
    return rs
# ---- model (mirror of src/lib/value-pick.ts liveFeatureRows/softmax/valuePicks) ----
def feats(hs):
    n = len(hs) or 1
    def norm(xs): s = sum(x for x in xs if x is not None); return [x / s if x is not None and s > 0 else None for x in xs]
    po = norm([1 / h['odds'] if h.get('odds') and h['odds'] > 1 else None for h in hs]); pa = norm([h['agf'] + 0.5 if h.get('agf') is not None else None for h in hs])
    ws = [h['kilo'] for h in hs if h.get('kilo') is not None]; wm = sum(ws) / len(ws) if ws else 0
    ag = [h['age'] for h in hs if h.get('age') is not None]; am = sum(ag) / len(ag) if ag else 0
    rows = []
    for i, h in enumerate(hs):
        m = po[i] if po[i] is not None else (pa[i] if pa[i] is not None else 1 / n); lm = math.log(max(m, 1e-4))
        rows.append([lm, math.log(max(pa[i], 1e-4)) - lm if po[i] is not None and pa[i] is not None else 0, (h['kilo'] - wm) / 2 if h.get('kilo') is not None else 0, h['age'] - am if h.get('age') is not None else 0])
    return rows
def softmax(X):
    s = [sum(v * W[k] for k, v in enumerate(x)) for x in X]; mx = max(s); e = [math.exp(v - mx) for v in s]; t = sum(e); return [v / t for v in e]
def pay(r, t, nums, ordered):
    key = '/'.join(map(str, nums)) if ordered else '/'.join(map(str, sorted(nums)))
    for (ty, combo, tl) in r['div']:
        if ty != t or tl is None: continue
        c = combo if ordered else '/'.join(map(str, sorted(int(x) for x in combo.split('/') if x.isdigit())))
        if c == key: return tl
    return 0.0
TYPES = ['ganyan', 'plase', 'ikili', 'sirali_ikili', 'plase_ikili', 'uclu']
def run(races, odds_of):
    res = {t: [] for t in TYPES}  # list of (stake, return)
    for r in races:
        hs = [h for h in r['horses'] if h['no'] is not None and h['finish'] is not None]
        o = odds_of(r, hs)
        if o is None: continue
        for h, (od, agf) in zip(hs, o): h['odds'], h['agf2'] = od, agf
        inp = [{'odds': h['odds'], 'agf': h['agf2'], 'kilo': h['kilo'], 'age': h['age']} for h in hs]
        if len(hs) < 4 or not any(x['odds'] for x in inp): continue
        p = softmax(feats(inp)); top = sorted(range(len(hs)), key=lambda j: -p[j])
        val = [j for j in range(len(hs)) if j != top[0] and inp[j]['odds'] and inp[j]['odds'] <= 40 and p[j] * inp[j]['odds'] > 1 + EDGE]
        if not val: continue
        v = max(val, key=lambda j: p[j] * inp[j]['odds']); vN, fN = hs[v]['no'], hs[top[0]]['no']; sN = hs[top[2] if top[1] == v else top[1]]['no']
        res['ganyan'].append((1, pay(r, 'GANYAN', [vN], False)))
        res['plase'].append((1, next((tl for ty, c, tl in r['div'] if ty == 'PLASE' and c.strip() == str(vN) and tl), 0.0)))
        res['ikili'].append((1, pay(r, 'İKİLİ', [vN, fN], False)))
        res['sirali_ikili'].append((2, pay(r, 'SIRALI İKİLİ', [vN, fN], True) + pay(r, 'SIRALI İKİLİ', [fN, vN], True)))
        res['plase_ikili'].append((1, pay(r, 'PLASE İKİLİ', [vN, fN], False)))
        perms = [[vN, fN, sN], [vN, sN, fN], [fN, vN, sN], [fN, sN, vN], [sN, vN, fN], [sN, fN, vN]]
        res['uclu'].append((6, sum(pay(r, 'ÜÇLÜ BAHİS', c, True) for c in perms)))
    return res
def wilson(h, n, z=1.96):
    if not n: return (None, None)
    p = h / n; d = 1 + z * z / n; c = (p + z * z / (2 * n)) / d; m = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d; return (max(0, c - m), min(1, c + m))
def boot(xs, B=2000, seed=7):
    if not xs: return (None, None)
    rnd = random.Random(seed); vals = []
    for _ in range(B):
        s = [xs[rnd.randrange(len(xs))] for _ in xs]; st = sum(a for a, _ in s); vals.append(sum(b for _, b in s) / st - 1)
    vals.sort(); return (vals[int(0.025 * B)], vals[int(0.975 * B) - 1])
def report(name, res, prerace):
    print(f'\n== {name} ==')
    print(f"{'tür':<13}{'N':>5}{'isabet%':>9}{'%95 CI':>16}{'ROI%':>8}{'%95 CI (bootstrap)':>22}{'kayıp serisi':>14}  kart")
    for t in TYPES:
        xs = res[t]; n = len(xs); h = sum(1 for _, b in xs if b > 0); st = sum(a for a, _ in xs); rt = sum(b for _, b in xs)
        lo, hi = wilson(h, n); blo, bhi = boot(xs); roi = rt / st - 1 if st else None
        mx = c = 0
        for _, b in xs: c = 0 if b > 0 else c + 1; mx = max(mx, c)
        ok = prerace and roi is not None and roi > 0 and n >= 50
        f = lambda x: '—' if x is None else f'{100 * x:.1f}'
        print(f"{t:<13}{n:>5}{f(h / n if n else None):>9}{(f(lo) + '–' + f(hi)):>16}{f(roi):>8}{(f(blo) + '–' + f(bhi)):>22}{mx:>14}  {'AÇILABİLİR' if ok else 'kapalı'}")
# ---- pre-race join ----
snaps = {}
for f in glob.glob(os.path.join(OD, 'data', '*', '*.json.gz')):
    day = os.path.basename(os.path.dirname(f)).replace('-', ''); hm = os.path.basename(f)[:4]
    if hm.isdigit(): snaps.setdefault(day, []).append((int(hm[:2]) * 60 + int(hm[2:]), f))
cache = {}
def snap_odds(r, hs):
    c = [x for x in sorted(snaps.get(r['day'], [])) if x[0] <= r['post'] - LEAD]
    if not c: return None
    f = c[-1][1]
    if f not in cache: cache[f] = json.load(gzip.open(f, 'rt', encoding='utf-8'))
    race = next((x for x in cache[f]['races'] if str(x['sehirId']) == str(r['sehir']) and x['raceNo'] == r['raceNo']), None)
    if not race: return None
    by = {h['no']: h for h in race['horses']}
    return [((by.get(h['no']) or {}).get('ganyan'), (by.get(h['no']) or {}).get('agf')) for h in hs]
res_days = load(['results'])
pre = [r for r in res_days if snaps.get(r['day'])]
print(f"Veri: {OD}  snapshot günleri={len(snaps)} ({min(snaps) if snaps else '—'}–{max(snaps) if snaps else '—'}), sonuç koşusu={len(res_days)}, snapshot ile eşleşen gün koşusu={len(pre)}, LEAD={LEAD} dk")
print(f"Model: dondurulmuş live ağırlıklar {W}, edge {EDGE} (eğitim 13–30.09.2026, kapanış oranları) → tüm koşular örneklem dışı")
report('YARIŞ ÖNCESİ (snapshot ganyan/AGF, ikramiye gerçek)', run(pre, snap_odds), True)
allr = load(['results', 'archive'])
if allr: print(f"\nKapanış seti: {len(allr)} koşu, {min(r['day'] for r in allr)}–{max(r['day'] for r in allr)}")
report('KAPANIŞ ORANLARI (sonuç sayfası; yarış öncesi DEĞİL, kart kuralı için sayılmaz)', run(allr, lambda r, hs: [(h['gny'], h['agf']) for h in hs]), False)
print('\nKart kuralı değişmedi: ROI>0 ve N>=50 ve yarış öncesi oran. Geçmiş sonuç gelecek garantisi değildir.')
