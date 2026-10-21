#!/usr/bin/env python3
"""GallopX odds snapshot parser (stdlib only). Usage:
  parse.py tabs <main.html>                 -> lines: sehirId<TAB>name<TAB>href<TAB>country (TR|GB|US|XX|MIXED)
  parse.py program <city.html> <sehirId> <name>  -> JSON list of races with per-horse ganyan + AGF%
"""
import sys, re, json, html as H
P = 'gunluk-GunlukYarisProgrami-'
def txt(s): return re.sub(r'\s+', ' ', H.unescape(re.sub(r'<[^>]+>', ' ', s))).strip()
def num(s):
    s = (s or '').strip()
    m = re.search(r'\d[\d.,]*', s)
    if not m: return None
    v = m.group(0)
    try: return float(v.replace('.', '').replace(',', '.')) if ',' in v else float(v)
    except ValueError: return None
def country(name):
    if re.search(r'Birle\u015fik\s*Krall\u0131k|\u0130ngiltere', name): return 'GB'
    if re.search(r'\bABD\b', name): return 'US'
    if name.strip().lower().startswith('karma'): return 'MIXED'
    return 'TR' if name.strip() in TR_CITIES else 'XX'
TR_CITIES = {'Adana', 'Ankara', 'Antalya', 'Bursa', 'Diyarbak\u0131r', 'Elaz\u0131\u011f', '\u0130stanbul', '\u0130zmir', 'Kocaeli', '\u015eanl\u0131urfa'}
import urllib.parse as Q
def tabs(t):
    out, seen = [], set()
    for m in re.finditer(r'<a[^>]*data-sehir-id="(\d+)"[^>]*href="([^"]+)"[^>]*>([^<]*)', t):
        if m.group(1) in seen: continue
        seen.add(m.group(1)); out.append((m.group(1), re.sub(r'\s*\(.*$', '', H.unescape(m.group(3))).strip(), Q.quote(H.unescape(m.group(2)), safe='/?&=%:+;,')))
    return out
def cell(row, k):
    m = re.search(r'<td class="' + P + k + r'"[^>]*>(.*?)</td>', row, re.S); return m.group(1) if m else ''
def program(t, sehir, name, cc=None):
    races = []; parts = re.split(r'class="race-details"', t)
    for seg in parts[1:]:
        det = txt(seg[:seg.find('<table')] if '<table' in seg else seg[:3000])[:200]
        rm = re.search(r'(\d+)\.\s*Ko\u015fu\s*(\d{1,2}[.:]\d{2})?', det)
        if not rm: continue
        horses = []
        for row in re.split(r'<tr', seg)[1:]:
            if P + 'AtAdi' not in row: continue
            c0 = cell(row, 'AtAdi'); am = re.search(r'<a[^>]*>(.*?)</a>', c0, re.S); nm = txt(am.group(1) if am else c0)
            if not nm: continue
            sira = num(txt(cell(row, 'SiraId'))); a = re.search(r'%\s*([\d,\.]+)\s*\((\d+)\)', H.unescape(cell(row, 'AGFORAN')))
            agft = re.search(r'title="%([\d,\.]+)', cell(row, 'AGFORAN'))
            horses.append({'no': int(sira) if sira else None, 'name': re.sub(r'\s*\(.*$', '', nm).split('  ')[0].strip(),
                'ganyan': num(txt(cell(row, 'Gny'))), 'agf': num(agft.group(1)) if agft else (num(a.group(1)) if a else None),
                'agfRank': int(a.group(2)) if a else None, 'kilo': num(txt(cell(row, 'Kilo')).split(' ')[0]),
                'jockey': txt(cell(row, 'JokeAdi')), 'son6': txt(cell(row, 'Son6Yaris')).replace(' ', ''), 'start': num(txt(cell(row, 'StartId')))})
        if horses: races.append({'sehirId': sehir, 'track': name, 'country': cc or country(name), 'raceNo': int(rm.group(1)), 'time': rm.group(2), 'detail': det, 'horses': horses})
    return races
if __name__ == '__main__':
    mode, f = sys.argv[1], sys.argv[2]; t = open(f, encoding='utf-8', errors='replace').read()
    if mode == 'tabs':
        for s, n, h in tabs(t): print(f'{s}\t{n}\t{h}\t{country(n)}')
    else: print(json.dumps(program(t, sys.argv[3], sys.argv[4], sys.argv[5] if len(sys.argv) > 5 else None), ensure_ascii=False))
