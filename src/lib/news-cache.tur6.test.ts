import { describe, it, expect, vi, beforeEach } from 'vitest';

const parseURL = vi.fn();
vi.mock('rss-parser', () => ({ default: class { parseURL(...a: any[]) { return parseURL(...a); } } }));

import { fetchNews, __clearNewsCacheForTests, NEWS_CACHE_TTL_MS } from '../../scraper';

const feed = { items: [{ title: 'At yarışı gündemi', contentSnippet: 'haber', link: 'https://x', pubDate: 'Fri, 18 Dec 2026 06:00:00 GMT' }] };

describe('TUR 6: news cache', () => {
  beforeEach(() => { parseURL.mockReset(); __clearNewsCacheForTests(); vi.useRealTimers(); });
  it('second request within TTL does not fetch Google News again', async () => {
    parseURL.mockResolvedValue(feed);
    const a = await fetchNews('TR');
    expect(a.length).toBe(1);
    const b = await fetchNews('TR');
    expect(b).toEqual(a);
    expect(parseURL).toHaveBeenCalledTimes(1);
  });
  it('parallel requests share one upstream fetch', async () => {
    parseURL.mockResolvedValue(feed);
    await Promise.all([fetchNews('TR'), fetchNews('TR'), fetchNews('TR')]);
    expect(parseURL).toHaveBeenCalledTimes(1);
  });
  it('after TTL the feed is fetched again', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-18T10:00:00Z'));
    parseURL.mockResolvedValue(feed);
    await fetchNews('TR');
    vi.setSystemTime(new Date(Date.parse('2026-12-18T10:00:00Z') + NEWS_CACHE_TTL_MS + 1));
    await fetchNews('TR');
    expect(parseURL).toHaveBeenCalledTimes(2);
  });
  it('failure returns empty and is retried after the short empty TTL', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-18T10:00:00Z'));
    parseURL.mockRejectedValue(new Error('down'));
    expect(await fetchNews('TR')).toEqual([]);
    expect(await fetchNews('TR')).toEqual([]);
    expect(parseURL).toHaveBeenCalledTimes(1);
    vi.setSystemTime(new Date('2026-12-18T10:01:01Z'));
    parseURL.mockResolvedValue(feed);
    expect((await fetchNews('TR')).length).toBe(1);
    expect(parseURL).toHaveBeenCalledTimes(2);
  });
});
