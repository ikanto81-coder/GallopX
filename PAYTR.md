# GallopX — PayTR Ödeme (TR)

PayTR **legacy / yedek** ödeme kanalıdır. Birincil sıra: **Polar > iyzico > PayTR > Stripe** (bkz. `BILLING.md`, `PREP-POLAR-IYZICO.md`). Stripe kullanılmayan stub olarak kalır.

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

- `GET /api/billing/status` → `polarConfigured`, `iyzicoConfigured`, `paytrConfigured`, `stripeConfigured`, `primary` (`polar` | `iyzico` | `paytr` | `stripe` | `none`)
- `POST /api/billing/paytr/token` → Firebase Bearer **veya** admin cookie (`gallopx_admin`) + `{ plan }` → iFrame token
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

Polar veya iyzico yapılandırıldığında arayüz onları tercih eder; yalnız PayTR doluysa PayTR iFrame kullanılır. Stripe yedek stub olarak durur.

## Kimlik (auth)

- **Google / Firebase kullanıcıları:** istemci `Authorization: Bearer <getIdToken()>` gönderir; sunucu `verifyFirebaseIdToken` ile doğrular.
- **Yönetici (admin email/password):** Firebase `user` yoktur; istemci `credentials: 'include'` ile cookie gönderir; sunucu `readAdminSession` ile `{ uid: 'admin:' + email, email }` üretir.
- İkisi de yoksa `401` + net TR mesajı.
