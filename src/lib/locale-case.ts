/** Dile duyarlı büyük/küçük harf: EN'de "i" → "I" (noktalı İ yok), TR'de "i" → "İ". */
export const htmlLangOf = (lang?: string): 'tr' | 'en' | 'es' => (lang === 'en' ? 'en' : lang === 'es' ? 'es' : 'tr');
export const localeOf = (lang?: string): string => (lang === 'en' ? 'en-US' : lang === 'es' ? 'es-ES' : 'tr-TR');
export const upperL = (s: unknown, lang?: string): string => String(s ?? '').toLocaleUpperCase(localeOf(lang));
export const lowerL = (s: unknown, lang?: string): string => String(s ?? '').toLocaleLowerCase(localeOf(lang));
