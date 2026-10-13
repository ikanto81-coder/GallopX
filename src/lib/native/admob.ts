/**
 * Native (Capacitor Android) AdMob banner. No-op on the web build.
 * IDs come from the native build type (android/app/build.gradle resValue) via the
 * GallopXAdConfig plugin: release = real ids + isTesting=false, debug = Google test ids.
 * Any failure falls back to TEST ids (never real ids in testing mode).
 */
import { Capacitor, registerPlugin } from '@capacitor/core';

export const ADMOB_TEST_BANNER_ID = 'ca-app-pub-3940256099942544/6300978111';

interface AdConfig { bannerId: string; isTesting: boolean }
const GallopXAdConfig = registerPlugin<{ get(): Promise<AdConfig> }>('GallopXAdConfig');
let cfgPromise: Promise<AdConfig> | null = null;
function adConfig(): Promise<AdConfig> {
  if (!cfgPromise) {
    cfgPromise = GallopXAdConfig.get()
      .then((c) => {
        const testing = c.isTesting !== false;
        const id = (c.bannerId || '').trim();
        // Safety: a testing build must never request real ids.
        if (!id || testing) return { bannerId: ADMOB_TEST_BANNER_ID, isTesting: true };
        return { bannerId: id, isTesting: false };
      })
      .catch(() => ({ bannerId: ADMOB_TEST_BANNER_ID, isTesting: true }));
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
