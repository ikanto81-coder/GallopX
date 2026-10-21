# Yarış öncesi ganyan + AGF kaydedici (VPS)

**Neden:** TJK sonuç sayfaları ve AGFv2 arşivi yalnız KAPANIŞ AGF/ganyanını tutar; yarış öncesi oran arşivi bulunamadı
(`tjk.org/muhtemel` sayfaları muhtemel ikramiyeleri gösterir ama yakalanma zamanı belirsizdir). Dürüst ROI için oranları kendimiz kaydediyoruz.

- Kurulum: `/workspace/gallopx/deploy/vps-odds-snapshot-install.sh` (hPanel). Kaynak dosyalar: `scripts/odds-snapshot/{snapshot.sh,parse.py}`.
- Kaynak: `https://www.tjk.org/TR/YarisSever/Info/Page/GunlukYarisProgrami` (hipodrom sekmeleri) →
  `.../Info/Sehir/GunlukYarisProgrami?SehirId=…` (Gny + AGFORAN sütunları; uygulamanın `src/lib/tjk-scraper.ts` ile aynı uç noktalar).
  Sonuçlar/ikramiyeler: `.../Info/Sehir/GunlukYarisSonuclari?…&Era=past` (23:50'de).
- Cron (TR saati): 11:00–23:00 her 30 dk snapshot; 23:50 günün sonuçları. flock, nice/ionice, 2–3 sn bekleme, 25 sn zaman aşımı + 1 tekrar.
- Dosyalar: `/root/gallopx-odds/data/YYYY-MM-DD/HHMM.json.gz` → `{capturedAt, date, races:[{sehirId, track, raceNo, time, horses:[{no,name,ganyan,agf,agfRank,kilo,jockey,son6,start}]}]}`;
  `results/YYYYMMDD-S.html.gz`; isteğe bağlı `archive/` (BACKFILL_DAYS, kapanış oranlı geçmiş sonuçlar). 120 gün saklama, <2G boş diskte durur.

## Backtest nasıl tüketir
`scripts/backtest-prerace.py` (VPS'te `vps-odds-backtest.sh`):
1. Her sonuç koşusu için, kalkıştan en az `LEAD_MIN` (varsayılan 5) dk önce alınmış EN SON snapshot seçilir; atlar program numarasıyla eşlenir.
2. Snapshot ganyan/AGF ile dondurulmuş "live" model (src/data/value-backtest.json, eğitim 13–30.09.2026) değer atını seçer (P×ganyan > 1+edge).
3. Ödemeler sonuç sayfasındaki gerçek ikramiyelerdir. Tür başına N, isabet % (Wilson %95), ROI (bootstrap %95), en uzun kayıp serisi.
4. Kart kuralı değişmez: ROI>0 **ve** N≥50 **ve** yarış öncesi oran. Kapanış seti ayrıca raporlanır ama kural için sayılmaz.
