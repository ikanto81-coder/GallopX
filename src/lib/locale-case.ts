/** Dile duyarlı büyük/küçük harf: EN'de "i" → "I" (noktalı İ yok), TR'de "i" → "İ". */
export const htmlLangOf = (lang?: string): 'tr' | 'en' | 'es' => (lang === 'en' ? 'en' : lang === 'es' ? 'es' : 'tr');
export const localeOf = (lang?: string): string => (lang === 'en' ? 'en-US' : lang === 'es' ? 'es-ES' : 'tr-TR');
export const upperL = (s: unknown, lang?: string): string => String(s ?? '').toLocaleUpperCase(localeOf(lang));
export const lowerL = (s: unknown, lang?: string): string => String(s ?? '').toLocaleLowerCase(localeOf(lang));

/** Percent text: TR keeps the leading sign (%55.3); every other language puts it after the number (55.3%). */
export const fmtPct = (v: string | number | null | undefined, lang?: string): string => (!lang || lang === 'tr' ? `%${v}` : `${v}%`);
