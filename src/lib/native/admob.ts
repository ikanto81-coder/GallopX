/**
 * Native (Capacitor Android) AdMob banner. No-op on the web build.
 * IDs: Google TEST ids until Ismail creates real units — replace via
 * VITE_ADMOB_BANNER_ID (build env) and android/app/src/main/res/values/strings.xml (admob_app_id).
 */
import { Capacitor } from '@capacitor/core';

export const ADMOB_TEST_BANNER_ID = 'ca-app-pub-3940256099942544/6300978111';
const BANNER_ID: string =
  ((import.meta as any).env?.VITE_ADMOB_BANNER_ID as string | undefined)?.trim() ||
  ADMOB_TEST_BANNER_ID;
const IS_TEST = BANNER_ID === ADMOB_TEST_BANNER_ID;

let initPromise: Promise<boolean> | null = null;
let bannerShown = false;
let sizeListener = false;

export const isNativeApp = () => Capacitor.isNativePlatform();

async function init(): Promise<boolean> {
  const { AdMob, AdmobConsentStatus } = await import('@capacitor-community/admob');
  await AdMob.initialize({ initializeForTesting: IS_TEST });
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
    const canRequest = await initPromise;
    if (!canRequest || bannerShown) return;
    await AdMob.showBanner({
      adId: BANNER_ID,
      adSize: BannerAdSize.ADAPTIVE_BANNER,
      position: BannerAdPosition.BOTTOM_CENTER,
      margin: 0,
      isTesting: IS_TEST,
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
