# GallopX — Üretim (Production) Dağıtım Notları

Bu dosya değişiklik #11 iskele işidir: üretim hosting hazırlığı.
Simülasyon kalibrasyonu (#12) burada yoktur.

## Hızlı özet

- Bağımlılık: paket kurulumu
- Derleme: dist üretir (vite + esbuild)
- Çalıştırma: node dist/server.cjs (start script)
- Sağlık ucu: /api/health
- Dinleme: tüm arayüzler; PORT yoksa 3000
- Konteyner: çok aşamalı imaj dosyası kökte

PaaS genelde PORT verir.

## Ortam değişkenleri (env)

- GEMINI_API_KEY: zorunlu (AI)
- APP_URL: önerilir (canlı site adresi)
- PORT: platform verir; yoksa 3000
- NODE_ENV: üretimde production
- PAYTR_MERCHANT_ID / KEY / SALT: birincil TR ödeme (boşsa stub)
- PAYTR_TEST_MODE: 1 test, 0 canlı
- PAYTR_AMOUNT_*: opsiyonel tutarlar (kuruş)
- STRIPE_SECRET_KEY: yedek; boşsa stub
- STRIPE_WEBHOOK_SECRET: Stripe açıksa
- STRIPE_PRICE_*: STANDARD / ANNUAL / PREMIUM / LIFETIME
- TJK_AUTH_KEY: opsiyonel; bossa ücretsiz TJK scraper
- THERACINGAPI_KEY / TPD_API_KEY: opsiyonel
- FIREBASE_SERVICE_ACCOUNT / FIRESTORE_DATABASE_ID: opsiyonel

Şablon: .env.example

## Konteyner / PaaS

1. Çok aşamalı imaj ile derleyin (etiket: gallopx-intelligence).
2. Port eşlemesi + GEMINI_API_KEY + APP_URL + NODE_ENV=production.
3. Sağlık: /api/health
4. BLOKAJ: bu kutuda bulut hesap anahtari yok; canlı yayın parent/dashboard ister. Dosyalar hazır.

## Doğrulama

- build başarılı
- production start ayağa kalkar
- /api/health status ok
- GEMINI_API_KEY set
- PayTR birincil / Stripe yedek; ikisi de stub olabilir; TJK opsiyonel
- Ayrıntı: PAYTR.md (tek çekim; Abonelik yetkisi ayrı)

## Kapsam dışı

- Simülasyon kalibrasyonu (#12) yapılmadı.
- Otomatik canlı yayın bu iskelede yok.

## Railway next steps

Project **GallopX** id: `b97b1b23-1c21-4cef-95ce-c54a85d79ed4`  
Service **gallopx-web** id: `e24287b8-6f9f-44c4-837b-e77dd9d538ba`  
Environment **production** id: `ebbf1524-de61-48ba-a403-3669d6cdef64`

Already set on Railway: `PORT`, `NODE_ENV`, `FIRESTORE_DATABASE_ID`, `PAYTR_TEST_MODE`.  
Healthcheck path: `/api/health`. Dockerfile path is set on the service.

**Blocker (morning):** connect a GitHub repo to the Railway service, **or** run `railway login` then `railway up` from this directory (`/workspace/gallopx/src`). Overnight prep does not run login/device-code flows.

After the first public URL is live:
1. Set `APP_URL` to that URL.
2. Add PayTR secrets: `PAYTR_MERCHANT_ID`, `PAYTR_MERCHANT_KEY`, `PAYTR_MERCHANT_SALT` (and set `PAYTR_TEST_MODE=0` only when going live).
3. Add `FIREBASE_SERVICE_ACCOUNT` (JSON) if Firestore admin is required in production.
4. Optionally `GEMINI_API_KEY` and any Stripe backup keys if used.

Do not commit real secrets; keep them only in Railway env / local `.env` (gitignored).

## Canlı Google Auth (2026-09-15)

- **Auth SPA (use this for Google login):** https://gallopx-auth-host.web.app
- **API (HTTPS):** https://72-62-165-94.sslip.io → VPS `:3000`
- Firebase project: `gallopx-auth-host` (Spark). AI Studio project `resolute-epoch-8sjh2` Hosting deploy/authorized-domain edits are 403 on Starter Tier.
- Do **not** open raw `http://72.62.165.94:3000` for Google sign-in (unauthorized domain).

