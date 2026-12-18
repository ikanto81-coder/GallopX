import Parser from 'rss-parser';
import axios from 'axios';
import * as cheerio from 'cheerio';
import { MVP_TURKEY_ONLY, DEFAULT_NEWS_COUNTRY } from './src/lib/features.js';
import { filterNewsItems } from './src/lib/news-filter.js';

const parser = new Parser();

export async function fetchNews(countryCode: string = 'tr') {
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
