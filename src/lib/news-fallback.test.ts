import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'fs';

vi.mock('rss-parser', () => ({ default: class { parseURL() { return Promise.reject(new Error('network down')); } } }));

describe('fetchNews on failure', () => {
  it('returns [] (no invented items) when the RSS fetch fails', async () => {
    const { fetchNews } = await import('../../scraper');
    const r = await fetchNews('TR');
    expect(r).toEqual([]);
  });
  it('scraper.ts contains no fabricated fallback headlines', () => {
    const src = readFileSync('scraper.ts', 'utf8');
    for (const s of ['news-fb-', "%45", 'TPD CANLI AKTARIM', 'SÜRPRİZ ARTIŞ', 'ZEMİN DEĞİŞİKLİĞİ']) expect(src).not.toContain(s);
  });
});
