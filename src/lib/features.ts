/**
 * GallopX MVP feature flags — change #9: Turkey-only scope.
 * Flip ENABLE_INTERNATIONAL to true later to restore world map / yearly bulletin / TheRacingAPI paths.
 */
export const ENABLE_INTERNATIONAL = false;

/** MVP is locked to Türkiye TJK program + simulation + virtual coupon */
export const MVP_TURKEY_ONLY = !ENABLE_INTERNATIONAL;

export const DEFAULT_NEWS_COUNTRY = 'tr';
export const DEFAULT_COUNTRY_LABEL = 'Türkiye';

export function isTurkeyCountry(country?: string | null): boolean {
  if (!country) return false;
  const c = country.toLowerCase();
  return (
    c.includes('türkiye') ||
    c.includes('turkiye') ||
    c === 'turkey' ||
    c === 'tr'
  );
}

export function isTurkeyTrackId(id?: string | null): boolean {
  return !!id && (id.startsWith('tr_') || id.startsWith('tjk_'));
}
