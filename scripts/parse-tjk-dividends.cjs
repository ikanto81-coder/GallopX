// Parse cached TJK GunlukYarisSonuclari city pages -> races with runners + REAL dividends.
// Usage: node scripts/parse-tjk-dividends.cjs <dir-with-YYYYMMDD-SEHIR.html> > scripts/data/tjk-results-dividends.json
const c = require('cheerio'), fs = require('fs'), path = require('path');
const dir = process.argv[2], R = 'gunluk-GunlukYarisSonuclari-';
const num = (s) => { const v = parseFloat(String(s).replace(/\./g, '').replace(',', '.')); return Number.isFinite(v) ? v : null; };
const numDot = (s) => { const v = parseFloat(String(s).replace(',', '.')); return Number.isFinite(v) ? v : null; };
const CITY = { 1: 'Adana', 2: 'İzmir', 3: 'İstanbul', 4: 'Bursa', 5: 'Ankara', 6: 'Şanlıurfa', 7: 'Elazığ', 8: 'Diyarbakır', 9: 'Kocaeli', 10: 'Antalya' };
const races = [];
for (const f of fs.readdirSync(dir).sort()) {
  const m = f.match(/^(\d{8})-(\d+)\.html$/); if (!m) continue;
  const html = fs.readFileSync(path.join(dir, f), 'utf8'); if (html.length < 5000) continue;
  const $ = c.load(html);
  $('div.races-panes > div').each((_, p) => {
    const $p = $(p); const det = $p.find('.race-details').first().text().replace(/\s+/g, ' ').trim();
    const rm = det.match(/(\d+)\.\s*Koşu\s*(\d{1,2}[.:]\d{2})?/); if (!rm) return;
    const dist = numDot((det.match(/(\d{3,4})\s*(Çim|Kum|Sentetik)/) || [])[1]);
    const tt = (det.match(/\d{3,4}\s*(Çim|Kum|Sentetik)/) || [])[1] || null;
    const horses = [];
    $p.find('table tbody tr').each((__, tr) => {
      const $t = $(tr); const g = (k) => $t.find('td.' + R + k).first();
      const raw = (g('AtAdi3').find('a').first().text() || g('AtAdi3').text()).replace(/\s+/g, ' ').trim();
      const no = (raw.match(/\((\d+)\)/) || [])[1]; const name = raw.replace(/\(\d+\).*$/, '').trim(); if (!name) return;
      const agfm = g('AGFORAN').text().match(/%\s*([\d,\.]+)/);
      horses.push({ no: no ? +no : null, name, finish: numDot(g('SONUCNO').text()), kilo: numDot(g('Kilo').text().trim().split(/[+\s]/)[0]),
        age: numDot((g('Yas').text().match(/\d+/) || [])[0]), jockey: g('JokeAdi').text().replace(/\s+/g, ' ').trim().replace(/\s*AP.*$/, ''),
        trainer: g('AntronorAdi').text().replace(/\s+/g, ' ').trim(), gny: numDot(g('Gny').text()), agf: agfm ? numDot(agfm[1]) : null,
        start: numDot(g('StartId').text()), hp: numDot(g('Hc').text()) });
    });
    horses.sort((a, b) => (a.no ?? 99) - (b.no ?? 99)); // no finish-order leak
    const div = [];
    $p.find('.bahisSonucCard h4').each((__, h) => { const s = $(h).find('span').map((i, x) => $(x).text().replace(/\s+/g, ' ').trim()).get();
      if (s.length >= 3) div.push({ type: s[0].replace(/^\d+\.\s*/, ''), combo: s[1], tl: num(s[2].replace(/[^\d.,]/g, '')) }); });
    if (horses.length) races.push({ date: m[1], sehir: +m[2], track: CITY[m[2]] || m[2], raceNo: +rm[1], time: rm[2] || null, distance: dist, trackType: tt, horses, dividends: div });
  });
}
process.stdout.write(JSON.stringify(races));
