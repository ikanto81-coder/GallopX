import { describe, it, expect } from 'vitest';
import { showAdFormat } from './ad-policy';
describe('ad policy', () => {
  it('banner/affiliate for all plans', () => { for (const p of ['free','standard','premium']) { expect(showAdFormat('banner',p)).toBe(true); expect(showAdFormat('affiliate',p)).toBe(true); } });
  it('interstitial/rewarded free only', () => { expect(showAdFormat('interstitial','premium')).toBe(false); expect(showAdFormat('rewarded','standard')).toBe(false); expect(showAdFormat('rewarded','free')).toBe(true); });
});
