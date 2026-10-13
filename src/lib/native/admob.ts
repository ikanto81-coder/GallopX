/**
 * Native (Capacitor Android) AdMob banner. No-op on the web build.
 * IDs come from the native build type (android/app/build.gradle resValue) via the
 * GallopXAdConfig plugin: release = real ids + isTesting=false, debug = Google test ids.
 * Any failure falls back to TEST ids (never real ids in testing mode).
 */
import { Capacitor, registerPlugin } from '@capacitor/core';

export const ADMOB_TEST_BANNER_ID = 'ca-app-pub-3940256099942544/6300978111';
export const ADMOB_TEST_INTERSTITIAL_ID = 'ca-app-pub-3940256099942544/1033173712';

interface AdConfig { bannerId: string; interstitialId: string; isTesting: boolean }
const GallopXAdConfig = registerPlugin<{ get(): Promise<AdConfig> }>('GallopXAdConfig');
const TEST_CFG: AdConfig = {
  bannerId: ADMOB_TEST_BANNER_ID,
  interstitialId: ADMOB_TEST_INTERSTITIAL_ID,
  isTesting: true,
};
let cfgPromise: Promise<AdConfig> | null = null;
function adConfig(): Promise<AdConfig> {
  if (!cfgPromise) {
    cfgPromise = GallopXAdConfig.get()
      .then((c) => {
        const testing = c.isTesting !== false;
        const id = (c.bannerId || '').trim();
        const iid = (c.interstitialId || '').trim();
        // Safety: a testing build must never request real ids.
        if (!id || !iid || testing) return TEST_CFG;
        return { bannerId: id, interstitialId: iid, isTesting: false };
      })
      .catch(() => TEST_CFG);
  }
  return cfgPromise;
}

let initPromise: Promise<boolean> | null = null;
let bannerShown = false;
let sizeListener = false;

export const isNativeApp = () => Capacitor.isNativePlatform();

async function init(): Promise<boolean> {
  const { AdMob, AdmobConsentStatus } = await import('@capacitor-community/admob');
  const { isTesting } = await adConfig();
  await AdMob.initialize({ initializeForTesting: isTesting });
  // UMP consent flow (GDPR/EEA etc.) must run before requesting ads.
  try {
    const info = await AdMob.requestConsentInfo();
    if (info.isConsentFormAvailable && info.status === AdmobConsentStatus.REQUIRED) {
      await AdMob.showConsentForm();
    }
    const after = await AdMob.requestConsentInfo();
    return after.canRequestAds !== false;
  } catch (e) {
    console.warn('[admob] consent', e);
    return false;
  }
}

/** Show/hide banner based on entitlement. Ads only for free, non-admin users. */
export async function syncNativeBanner(showAds: boolean): Promise<void> {
  if (!isNativeApp()) return;
  adsEligible = showAds;
  if (showAds) void preloadInterstitial();
  try {
    const { AdMob, BannerAdPosition, BannerAdSize } = await import('@capacitor-community/admob');
    if (!showAds) {
      if (bannerShown) {
        await AdMob.removeBanner();
        bannerShown = false;
        document.body.style.paddingBottom = '';
      }
      return;
    }
    if (!initPromise) initPromise = init();
    // UMP consent (inside init) must complete before any ad request.
    const canRequest = await initPromise;
    if (!canRequest || bannerShown) return;
    const { bannerId, isTesting } = await adConfig();
    await AdMob.showBanner({
      adId: bannerId,
      adSize: BannerAdSize.ADAPTIVE_BANNER,
      position: BannerAdPosition.BOTTOM_CENTER,
      margin: 0,
      isTesting,
    });
    bannerShown = true;
    if (!sizeListener) {
      sizeListener = true;
      const { BannerAdPluginEvents } = await import('@capacitor-community/admob');
      AdMob.addListener(BannerAdPluginEvents.SizeChanged, (info: { height: number }) => {
        document.body.style.paddingBottom = info?.height ? `${info.height}px` : '';
      });
    }
  } catch (e) {
    console.warn('[admob] banner', e);
  }
}

/* ------------------------------------------------------------------ */
/* Interstitial (policy-compliant, natural breaks only)               */
/* ------------------------------------------------------------------ */
/** Min gap between two interstitials. */
export const INTERSTITIAL_COOLDOWN_MS = 3 * 60 * 1000;
/** No interstitial this soon after app launch or resume (protects launch/resume). */
const LAUNCH_GRACE_MS = 60 * 1000;

let adsEligible = false; // free + non-admin, set by syncNativeBanner (server plan)
let interstitialReady = false;
let interstitialLoading = false;
let interstitialShowing = false;
let interstitialListeners = false;
let lastInterstitialAt = 0;
let graceUntil = Date.now() + LAUNCH_GRACE_MS;
let pendingBreak = false; // a completed action (e.g. finished simulation) happened

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && !interstitialShowing) {
      graceUntil = Date.now() + LAUNCH_GRACE_MS; // never on resume
      pendingBreak = false;
    }
  });
}

async function preloadInterstitial(): Promise<void> {
  if (!isNativeApp() || !adsEligible || interstitialReady || interstitialLoading) return;
  interstitialLoading = true;
  try {
    if (!initPromise) initPromise = init();
    if (!(await initPromise)) return; // UMP consent first; no consent -> no ads
    const { AdMob, InterstitialAdPluginEvents } = await import('@capacitor-community/admob');
    if (!interstitialListeners) {
      interstitialListeners = true;
      AdMob.addListener(InterstitialAdPluginEvents.Dismissed, () => {
        interstitialShowing = false;
        interstitialReady = false;
        void preloadInterstitial();
      });
      AdMob.addListener(InterstitialAdPluginEvents.FailedToShow, () => {
        interstitialShowing = false;
        interstitialReady = false;
      });
    }
    const { interstitialId, isTesting } = await adConfig();
    await AdMob.prepareInterstitial({ adId: interstitialId, isTesting });
    interstitialReady = true;
  } catch (e) {
    interstitialReady = false;
    console.warn('[admob] interstitial load', e);
  } finally {
    interstitialLoading = false;
  }
}

/** Call when the user completes an action (e.g. a race simulation reached its result). */
export function markNaturalBreak(): void {
  if (!isNativeApp() || !adsEligible) return;
  pendingBreak = true;
  void preloadInterstitial();
}

/**
 * Call at a natural transition (user leaves a finished result / switches main tab after
 * a completed action). Shows only if: eligible, a completed action is pending, ad already
 * loaded, cooldown & launch/resume grace passed, and caller says context is safe.
 */
export async function maybeShowInterstitial(safeContext: boolean): Promise<boolean> {
  if (!isNativeApp() || !adsEligible || !pendingBreak) return false;
  if (!safeContext) return false;
  const now = Date.now();
  if (now < graceUntil || now - lastInterstitialAt < INTERSTITIAL_COOLDOWN_MS) return false;
  if (!interstitialReady || interstitialShowing) {
    void preloadInterstitial();
    return false; // never wait for a load at a transition
  }
  pendingBreak = false;
  try {
    const { AdMob } = await import('@capacitor-community/admob');
    interstitialShowing = true;
    interstitialReady = false;
    lastInterstitialAt = now;
    await AdMob.showInterstitial();
    return true;
  } catch (e) {
    interstitialShowing = false;
    console.warn('[admob] interstitial show', e);
    void preloadInterstitial();
    return false;
  }
}
