// AdMob and AdSense are strictly disabled for GallopX per policy.
export function isNativeApp(): boolean { return false; }
export async function syncNativeBanner(_eligible: boolean): Promise<void> {}
export function markNaturalBreak(): void {}
export async function maybeShowInterstitial(_eligible: boolean): Promise<void> {}
