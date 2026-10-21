/** Ismail rule (2026-10-21, all apps): fixed banner + affiliate slots show for all plans; only interstitial/rewarded are hidden for paid plans. */
export type AdFormat = 'banner' | 'affiliate' | 'interstitial' | 'rewarded';
export function showAdFormat(format: AdFormat, plan: string): boolean {
  if (format === 'banner' || format === 'affiliate') return true;
  return plan === 'free';
}
