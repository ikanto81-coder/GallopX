# Değerli Sürpriz backtest (gerçek TJK sonuç + ikramiye)

Üretildi: 2026-10-21T16:41:44.421Z

Veri: TJK GunlukYarisSonuclari şehir sayfaları (önbellek, 52 hipodrom-gün), gerçek ikramiye (dividend) satırları. Tüm dönem 20260913–20261012, 364 koşu / 4001 at. Eğitim 20260913–20260930 (248 koşu), test 20261001–20261012 (116 koşu).

**Yarış öncesi oran yok:** Ganyan/AGF değerleri sonuç sayfasındaki KAPANIŞ değerleridir; yarış öncesi anlık oran arşivi yok. Bu yüzden 'değer' seçimi, kapanış oranı biliniyormuş gibi yapılır; gerçek kullanımda oran son dakikada değişir → ROI gerçekte daha kötü olabilir. Örnek küçüktür (12 test günü). İkramiyeler TJK'nın 1 birim için yayımladığı tutardır. Geçmiş sonuç gelecek garantisi değildir.

Seçilen kenar payı (yalnız eğitimde seçildi): full 0.1, live 0.1.

## TEST — full model (form/jokey/antrenör/dinlenme/sıklet/HP/pist+mesafe + piyasa)
Koşu (seçim yapılan): 21

| Tür | N | İsabet | İsabet % | Yatırılan (birim) | Dönen | ROI | En uzun kayıp serisi |
|---|---|---|---|---|---|---|---|
| ganyan | 21 | 1 | 4.8% | 21 | 25.1 | 19.5% | 20 |
| plase | 21 | 3 | 14.3% | 21 | 14.95 | -28.8% | 7 |
| ikili | 21 | 1 | 4.8% | 21 | 12.1 | -42.4% | 14 |
| sirali_ikili | 21 | 2 | 9.5% | 42 | 20.25 | -51.8% | 10 |
| plase_ikili | 21 | 2 | 9.5% | 21 | 15.9 | -24.3% | 12 |
| uclu | 21 | 1 | 4.8% | 126 | 104.3 | -17.2% | 14 |

## TEST — live model (uygulamada kullanılan: piyasa + AGF + sıklet + yaş)
Koşu: 14

| Tür | N | İsabet | İsabet % | Yatırılan (birim) | Dönen | ROI | En uzun kayıp serisi |
|---|---|---|---|---|---|---|---|
| ganyan | 14 | 1 | 7.1% | 14 | 25.1 | 79.3% | 13 |
| plase | 14 | 2 | 14.3% | 14 | 10.05 | -28.2% | 7 |
| ikili | 14 | 1 | 7.1% | 14 | 12.1 | -13.6% | 9 |
| sirali_ikili | 14 | 2 | 14.3% | 28 | 20.25 | -27.7% | 6 |
| plase_ikili | 14 | 1 | 7.1% | 14 | 6.4 | -54.3% | 9 |
| uclu | 14 | 1 | 7.1% | 84 | 104.3 | 24.2% | 9 |

## TEST — yalnız piyasa, kenar 0 (karşılaştırma)

| Tür | N | İsabet | İsabet % | Yatırılan (birim) | Dönen | ROI | En uzun kayıp serisi |
|---|---|---|---|---|---|---|---|
| ganyan | 0 | 0 | —% | 0 | 0 | —% | 0 |
| plase | 0 | 0 | —% | 0 | 0 | —% | 0 |
| ikili | 0 | 0 | —% | 0 | 0 | —% | 0 |
| sirali_ikili | 0 | 0 | —% | 0 | 0 | —% | 0 |
| plase_ikili | 0 | 0 | —% | 0 | 0 | —% | 0 |
| uclu | 0 | 0 | —% | 0 | 0 | —% | 0 |

## Kolay öneri stratejisi (türler yalnız eğitimde seçildi)

```json
{
 "chosenOnTrain": [
  "ganyan",
  "plase_ikili"
 ],
 "trainRoiPct": {
  "ganyan": 61.6,
  "plase_ikili": 35
 },
 "test": {
  "period": "20261001–20261012",
  "races": 14,
  "hits": 2,
  "hitPct": 14.3,
  "staked": 28,
  "returned": 31.5,
  "roiPct": 12.5,
  "longestLosingStreak": 8
 },
 "minTestBets": 50,
 "approvalRuleTr": "Tür ancak test (görülmemiş) döneminde ROI > 0, en az 50 bahis ve yarış öncesi oran verisiyle ölçülmüşse önerilir.",
 "approvedTypes": []
}
```

## Kalibrasyon (test, kazanma)

```json
{
 "full": {
  "races": 116,
  "logLoss": 1.9455,
  "win": [
   {
    "range": "0-5%",
    "n": 554,
    "predictedPct": 2.3,
    "actualPct": 1.6
   },
   {
    "range": "5-10%",
    "n": 239,
    "predictedPct": 7.2,
    "actualPct": 9.6
   },
   {
    "range": "10-20%",
    "n": 259,
    "predictedPct": 14,
    "actualPct": 15.8
   },
   {
    "range": "20-30%",
    "n": 101,
    "predictedPct": 23.9,
    "actualPct": 24.8
   },
   {
    "range": "30-50%",
    "n": 53,
    "predictedPct": 37.8,
    "actualPct": 32.1
   },
   {
    "range": "50-100%",
    "n": 9,
    "predictedPct": 57.9,
    "actualPct": 11.1
   }
  ],
  "placeMeanPredPct": 26.7,
  "placeActualPct": 27.2
 },
 "live": {
  "races": 116,
  "logLoss": 1.9453,
  "win": [
   {
    "range": "0-5%",
    "n": 537,
    "predictedPct": 2.4,
    "actualPct": 1.9
   },
   {
    "range": "5-10%",
    "n": 256,
    "predictedPct": 7.3,
    "actualPct": 9.4
   },
   {
    "range": "10-20%",
    "n": 264,
    "predictedPct": 14.1,
    "actualPct": 15.9
   },
   {
    "range": "20-30%",
    "n": 104,
    "predictedPct": 24.1,
    "actualPct": 22.1
   },
   {
    "range": "30-50%",
    "n": 45,
    "predictedPct": 37.3,
    "actualPct": 35.6
   },
   {
    "range": "50-100%",
    "n": 9,
    "predictedPct": 57.2,
    "actualPct": 11.1
   }
  ],
  "placeMeanPredPct": 26.7,
  "placeActualPct": 27.2
 },
 "marketOnly": {
  "races": 116,
  "logLoss": 1.9502,
  "win": [
   {
    "range": "0-5%",
    "n": 532,
    "predictedPct": 2.7,
    "actualPct": 2.4
   },
   {
    "range": "5-10%",
    "n": 271,
    "predictedPct": 7.3,
    "actualPct": 8.5
   },
   {
    "range": "10-20%",
    "n": 253,
    "predictedPct": 14,
    "actualPct": 14.6
   },
   {
    "range": "20-30%",
    "n": 101,
    "predictedPct": 24.3,
    "actualPct": 24.8
   },
   {
    "range": "30-50%",
    "n": 54,
    "predictedPct": 37,
    "actualPct": 31.5
   },
   {
    "range": "50-100%",
    "n": 4,
    "predictedPct": 54.2,
    "actualPct": 25
   }
  ],
  "placeMeanPredPct": 26.7,
  "placeActualPct": 27.2
 }
}
```
