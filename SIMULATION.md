# Sanal Simülasyon Formülü (GallopX — değişiklik #12)

> **Yasal çerçeve:** Bu bir **sanal** yarış / kupon simülasyonudur. Gerçek bahis değildir; TPD veya canlı pist sensörü iddiası yoktur. Para yatırılmaz; kupon TJK’ya iletilmez.

## Amaç

Canlı yarış animasyonu ve sanal kupon (win% / potansiyel getiri) aynı **deterministik heuristik** ile hizalanır. Saf rastgele skor kullanılmaz. Gemini varsa yalnızca **açıklama katmanı**dır; Gemini yoksa veya hata verirse aynı heuristik skor döner.

## Ham skor (tek at)

```
ham = kondisyon + form + AGF + oran + kilo + jokey + zemin + kalibrasyon
```

| Bileşen | Kaynak | Kabaca katkı |
|--------|--------|----------------|
| **Kondisyon** | fitness×0.35 + stamina×0.3 + gallop rating×2.5 − injury×0.15 | ~0–70 |
| **Form** | TJK `Son6` + varsa `history` pozisyonları | ~0–45 |
| **AGF** | Program AGF % × 0.45 (tavan 25) | 0–25 |
| **Oran** | `liveOdds` / kapanış oranı → `22/√oran` | 0–22 |
| **Kilo** | 57 kg referans; hafif bonus / ağır ceza | ±6 |
| **Jokey** | Jokey `winRate` veya bilinen isim listesi | 0–15 |
| **Zemin/hava** | preferredTrack + trackType vs yağış / pist | ~±20 |
| **Kalibrasyon** | Günlük TJK sonuç scrape (soft-fail: boşsa 0) | ±12 |

Kod: `src/src/utils/simulationEngine.ts` → `computeRawScore`.

## Kazanma yüzdesi (alan)

Alandaki atların ham skorları **softmax** (sıcaklık ≈ 18) ile yüzdeye çevrilir; toplam ≈ %100.
AGF alanı doluysa (≥ yarısı): `win% ≈ 0.7×AGF_norm + 0.3×softmax` — TJK AGF en yakın doğru tahmine yaklaşır.

- Tek seçim: o atın `winPercent`
- Bacaktaki çoklu seçim: seçilenlerin yüzdeleri toplanır (tavan 100)
- Çok bacaklı kupon: bacak yüzdelerinin çarpımı (bağımsız varsayım) — `estimateCouponWinPercent`
- Kupon UI: "Kuponu Simüle Et" anındaki % dondurulur; stub/`aiScore/2` kullanılmaz

Canlı simülasyon hızı: normalize(ham) + **seeded** küçük gürültü (±~%8). Seed dokümante: `chaosSeed` + `horseId` → mulberry32. Skorun kendisi seed’sizdir.

## Gemini

`/api/analyze-weather-horse` başarısız olursa `geminiFallbackAnalysis` deterministik skor + Türkçe açıklama üretir — rastgele 65–85 aralığı **kullanılmaz**.

## Soft-fail

TJK sonuç scrape boş/hata → kalibrasyon bileşeni 0, uygulama çalışmaya devam eder. API anahtarı gerekmez.
