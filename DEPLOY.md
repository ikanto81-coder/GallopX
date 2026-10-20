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

## Current setup (2026-10-21)

- **Site + API (same origin):** https://gallopxapp.com. `www.gallopxapp.com` 301s to the apex.
- **Hosting:** Hostinger VPS, Docker container `gallopx` on `127.0.0.1:3000` (`--restart unless-stopped`). Staging is `gallopx-staging` on `127.0.0.1:3901` (https://staging.gallopxapp.com).
- **nginx + TLS (certbot):** managed by Pyro (shared VPS). Do not edit nginx, ufw, ssh or certbot from this repo.
- **Env:** `APP_URL=https://gallopxapp.com`, `BILLING_BASE_URL=https://gallopxapp.com`, `CORS_EXTRA_ORIGIN=https://www.gallopxapp.com`.
- **Firebase Auth:** gallopxapp.com must be in Firebase Console → Authentication → Settings → Authorized domains. By default the client's authDomain is the project's `*.firebaseapp.com`, which keeps `*.firebaseapp.com` in the CSP `frame-src`/`connect-src`.

### Firebase authDomain on gallopxapp.com (staging flag)
- **Enable (staging only):**
  1. Build with `--build-arg VITE_FIREBASE_AUTH_DOMAIN=staging.gallopxapp.com`.
  2. Run with `-e FIREBASE_AUTH_PROXY_TARGET=https://<project>.firebaseapp.com`. Express then proxies `/__/auth/*` and `/__/firebase/*`.
  3. Add `https://staging.gallopxapp.com/__/auth/handler` to the OAuth client's authorized redirect URIs (Google Cloud console).
- **Prod is unchanged** while both flags are unset (that is the default).
- **Rollback:** rebuild without the build arg (or redeploy the previous image tag `gallopx-staging-prev-<sha>`) and drop `FIREBASE_AUTH_PROXY_TARGET`. No data migration is involved, and the redirect URI can stay.

### Admin cookie SameSite (2026-10-21)
- The default is now `SameSite=Strict` (plus `Secure` on HTTPS). Override with env `ADMIN_COOKIE_SAMESITE=lax|none`.
- **Include in the staging e2e login test; if it breaks, revert to Lax** (`-e ADMIN_COOKIE_SAMESITE=lax`, no rebuild needed).
