# GallopX Android (Capacitor 7)

- appId `com.cairakuzey.gallopx`, name GallopX, versionCode 3 / 1.2, minSdk 23, target/compile 35.
- Web assets bundled (`dist-app`, built with VITE_API_BASE=https://72-62-165-94.sslip.io, VITE_GROWTH_MODE=0).
- WebView origin = https://gallopx-auth-host.web.app (capacitor `server.hostname`) so the existing API CORS allowlist and Firebase authorized domains apply with no server change. Third-party cookies enabled in MainActivity (admin session cookie).
- Ads: `@capacitor-community/admob` 7.2.0, `src/lib/native/admob.ts`. UMP consent → adaptive bottom banner. Only free + non-admin. AdSense web slots are disabled in the app.
- Google sign-in is disabled in the app (Google blocks OAuth in WebViews); email/password + admin login work.

## Build
```
VITE_API_BASE=https://72-62-165-94.sslip.io VITE_GROWTH_MODE=0 npx vite build --outDir dist-app
npx cap sync android
cd android && ./gradlew assembleDebug bundleRelease   # release signing reads ~/secrets/gallopx/keystore.properties
```
Bump `versionCode` in android/app/build.gradle for every Play upload.

# AdMob checklist for Ismail (publisher pub-5931271388605938)
1. AdMob → Apps → Add app → Android → "not listed yet" → name GallopX (later link to Play listing com.cairakuzey.gallopx). Copy the **App ID** `ca-app-pub-5931271388605938~NNNNNNNNNN`.
2. In that app → Ad units → Banner (e.g. "gallopx_bottom_banner"). Copy **unit ID** `ca-app-pub-5931271388605938/NNNNNNNNNN`.
3. app-ads.txt: once the domain is live, serve at `https://<domain>/app-ads.txt`:
   `google.com, pub-5931271388605938, DIRECT, f08c47fec0942fa0`
   and put the same domain as the developer website in the Play Store listing.
4. Privacy & messaging → GDPR (European regulations) message → create for the GallopX app, link privacy policy URL, publish. (Optional: US state regulations message.) Without a published message the UMP form will not appear.
5. Payments/tax/identity verification in AdMob if not done; add your test device in AdMob (Settings → Test devices) before testing real IDs — never click your own live ads.
6. Replace config lines then rebuild:
   - `android/app/src/main/res/values/strings.xml` → `admob_app_id` = real App ID (currently test `ca-app-pub-3940256099942544~3347511713`).
   - Build env `VITE_ADMOB_BANNER_ID=<real banner unit id>` (default = test `ca-app-pub-3940256099942544/6300978111`; when real ID is set, isTesting turns off automatically).

## AdMob IDs (v1.1)
- release: App ID ca-app-pub-5931271388605938~2559574447, banner ca-app-pub-5931271388605938/3078449190, isTesting=false.
- debug: Google test App ID ca-app-pub-3940256099942544~3347511713, banner ca-app-pub-3940256099942544/6300978111, isTesting=true.
- Set in android/app/build.gradle buildTypes (resValue); JS reads them via the native GallopXAdConfig plugin (AdConfigPlugin.java). UMP consent runs before the first banner request.

## Interstitial (v1.2)
- release ca-app-pub-5931271388605938/7757639819, debug test ca-app-pub-3940256099942544/1033173712 (resValue admob_interstitial_id).
- Only after UMP consent; preloaded; shown only on a main-tab switch after a finished race simulation; >=3 min apart; not within 60 s of launch/resume; never to/from subscription/settings, never with auth modal/menus open; free non-admin only; skipped if not loaded.
