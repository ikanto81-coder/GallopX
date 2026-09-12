# GallopX — PayTR Ödeme (TR)

PayTR birincil ödeme kanalıdır; Stripe yedek stub olarak kalır.

## Ortam değişkenleri

| Değişken | Açıklama |
| --- | --- |
| `PAYTR_MERCHANT_ID` | Mağaza no |
| `PAYTR_MERCHANT_KEY` | Mağaza parolası (key) |
| `PAYTR_MERCHANT_SALT` | Mağaza gizli tuz (salt) |
| `PAYTR_TEST_MODE` | `1` test, `0` canlı |
| `PAYTR_AMOUNT_*` | Opsiyonel tutarlar (kuruş): STANDARD, STANDARD_ANNUAL, PREMIUM, PREMIUM_ANNUAL, LIFETIME |
| `APP_URL` | ok_url / fail_url / bildirim URL tabanı |

Boş merchant bilgisi → stub mod (`mode: 'stub'`). Sahte canlı anahtar kullanmayın.

## API

- `GET /api/billing/status` → `paytrConfigured`, `stripeConfigured`, `primary` (`paytr` | `stripe` | `none`)
- `POST /api/billing/paytr/token` → Firebase Bearer + `{ plan }` → iFrame token
- `POST /api/billing/paytr/notify` → PayTR bildirim; hash doğrulama; `billing_events/{merchant_oid}` ile idempotent; başarıda `subscriptionPlan` + `subscriptionExpiresAt`; düz metin `OK`
- `GET /api/billing/sync-plan` → Bearer ile süre kontrolü; süresi dolmuş ücretli planı `free` yapar

Bildirim URL (Mağaza Paneli): `{APP_URL}/api/billing/paytr/notify`

## Abonelik / tek çekim

**Tekrarlayan (recurring) tahsilat için ayrı PayTR Abonelik yetkisi gerekir.**  
İlk sürüm: tek çekim plan yükseltme (aylık +30 gün, yıllık +365 gün, lifetime süresiz). Abonelik yetkisi onaylanana kadar otomatik yenileme yoktur; `subscriptionExpiresAt` dolunca AuthContext / sync-plan planı `free` yapar.

## Akış

1. Kullanıcı “PayTR ile öde” → sunucu `get-token` (HMAC) → iFrame token
2. iFrame: `https://www.paytr.com/odeme/guvenli/{token}`
3. PayTR → `/api/billing/paytr/notify` → plan güncelle → `OK`
4. Kullanıcı `merchant_ok_url` / `merchant_fail_url` ile uygulamaya döner

Stripe checkout/webhook yedek olarak durur; PayTR yapılandırıldığında arayüz PayTR’yi tercih eder.
