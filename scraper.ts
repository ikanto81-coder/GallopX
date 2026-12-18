import Parser from 'rss-parser';
import axios from 'axios';
import * as cheerio from 'cheerio';
import { MVP_TURKEY_ONLY, DEFAULT_NEWS_COUNTRY } from './src/lib/features.js';
import { filterNewsItems } from './src/lib/news-filter.js';

const parser = new Parser();

// TUR 6: short in-memory cache. Every /api/data/news request used to fetch Google News RSS again;
// logged-in users bypass the nginx microcache, so each of them hit Google. 5 min is fine for headlines.
export const NEWS_CACHE_TTL_MS = 5 * 60_000;
export const NEWS_EMPTY_CACHE_TTL_MS = 60_000; // failures/empty results cached briefly to avoid hammering Google
const newsCache = new Map<string, { at: number; ttl: number; data: any[] }>();
const newsInflight = new Map<string, Promise<any[]>>();

export async function fetchNews(countryCode: string = 'tr'): Promise<any[]> {
  if (MVP_TURKEY_ONLY) countryCode = DEFAULT_NEWS_COUNTRY;
  const key = String(countryCode || 'tr').toLowerCase();
  const hit = newsCache.get(key);
  const now = Date.now();
  if (hit && now >= hit.at && now - hit.at < hit.ttl) return hit.data;
  const pending = newsInflight.get(key);
  if (pending) return pending;
  const p = fetchNewsUncached(key).then((data) => {
    newsCache.set(key, { at: Date.now(), ttl: data.length ? NEWS_CACHE_TTL_MS : NEWS_EMPTY_CACHE_TTL_MS, data });
    return data;
  }).finally(() => { newsInflight.delete(key); });
  newsInflight.set(key, p);
  return p;
}

/** Test helper. */
export function __clearNewsCacheForTests(): void { newsCache.clear(); newsInflight.clear(); }

async function fetchNewsUncached(countryCode: string): Promise<any[]> {
  try {
    if (MVP_TURKEY_ONLY) countryCode = DEFAULT_NEWS_COUNTRY;
    let query = 'at yarışı';
    let hl = 'tr';
    let gl = 'TR';
    
    if (countryCode === 'uk') {
      query = 'horse racing';
      hl = 'en-GB';
      gl = 'GB';
    } else if (countryCode === 'us') {
      query = 'horse racing';
      hl = 'en-US';
      gl = 'US';
    } else if (countryCode === 'fr') {
      query = 'course hippique';
      hl = 'fr';
      gl = 'FR';
    } else if (countryCode === 'au') {
      query = 'horse racing australia';
      hl = 'en-AU';
      gl = 'AU';
    } else {
      query = 'at yarışı';
      hl = 'tr';
      gl = 'TR';
    }

    const feedUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=${hl}&gl=${gl}&ceid=${gl}:${hl.split('-')[0]}`;
    const feed = await parser.parseURL(feedUrl);
    
    if (!feed || !feed.items || feed.items.length === 0) {
        throw new Error("No news items found.");
    }

    // Server-side: drop winnings/jackpot-type headlines, then take 5
    const mapped = feed.items.slice(0, 40).map((item) => ({
      title: item.title,
      content: item.contentSnippet || item.description || "Haber detayları için tıklayınız.",
      link: item.link,
      date: item.pubDate ? new Date(item.pubDate).toISOString() : new Date().toISOString()
    }));
    const kept = filterNewsItems(mapped);
    if (!kept.length) throw new Error("No news items after winnings filter.");
    return kept.slice(0, 5).map((n, index) => ({ id: `news-${index}`, ...n }));
  } catch (error: any) {
    console.error("News scraping failed:", error.message);
    // No invented fallback items: return empty so the UI shows a neutral empty state.
    return [];
  }
}
