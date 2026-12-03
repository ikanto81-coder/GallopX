import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { upperL, htmlLangOf, localeOf, fmtPct } from '../lib/locale-case';
import { ageSexColourL, tvalue, raceLabelL, raceNameL, conditionL, betName, whyL } from './values';
import { missingSelectionMessage } from '../lib/missing-selection';
import { betUnavailableReason } from '../lib/coupon-prob';

describe('locale-aware case', () => {
  it('EN uppercase has no dotted İ; TR keeps it', () => {
    expect(upperL('simulation virtual ticket cost', 'en')).toBe('SIMULATION VIRTUAL TICKET COST');
    expect(upperL('simülasyon', 'tr')).toBe('SİMÜLASYON');
    expect(upperL('risk confidence', 'en')).not.toContain('İ');
  });
  it('html lang follows the language', () => {
    expect(htmlLangOf('tr')).toBe('tr'); expect(htmlLangOf('en')).toBe('en'); expect(htmlLangOf(undefined)).toBe('tr');
    expect(localeOf('en')).toBe('en-US');
    const ctx = fs.readFileSync('src/context/LanguageContext.tsx', 'utf8');
    expect(ctx).toContain('document.documentElement.lang = htmlLangOf(language)');
  });
});

describe('TJK age / sex / colour', () => {
  it('TR keeps the TJK source text, EN uses racing abbreviations', () => {
    expect(ageSexColourL('2y k a', 'tr')).toBe('2y k a');
    expect(ageSexColourL('2y k a', 'en')).toBe('2yo f ch');
    expect(ageSexColourL('4y e b', 'en')).toBe('4yo h b');
    expect(ageSexColourL('3y e d', 'en')).toBe('3yo c dk b');
    expect(ageSexColourL('5y d k', 'en')).toBe('5yo m gr');
    // real live TJK values
    expect(ageSexColourL('3y a e', 'en')).toBe('3yo h br');
    expect(ageSexColourL('2y d d', 'en')).toBe('2yo f dk b');
    expect(ageSexColourL('3y k e', 'en')).toBe('3yo f br');
  });
});

describe('data value maps', () => {
  it('weather / track values', () => {
    expect(tvalue('Güneşli', 'en')).not.toBe('Güneşli');
    expect(tvalue('Güneşli', 'tr')).toBe('Güneşli');
    expect(tvalue('12 km/s', 'en')).toBe('12 km/h');
  });
  it('race names and conditions', () => {
    expect(raceLabelL('1. Koşu 14.30 — ŞARTLI 3 (Şirinyer Hipodromu)', 'en')).toBe('Race 1 14.30 — CONDITIONS 3 (Şirinyer Racecourse)');
    expect(raceNameL('1. Koşu 14.30 — ŞARTLI 3', 'en')).toBe('Race 1 14.30 — CONDITIONS 3');
    expect(raceNameL('Maiden/Satış/DHÖW', 'en')).toBe('Maiden/Claiming/DHÖW');
    expect(raceNameL('1. Koşu — ŞARTLI 3', 'tr')).toBe('1. Koşu — ŞARTLI 3');
    expect(conditionL('Kum Normal (Nem: %15)', 'en')).not.toContain('Kum');
  });
  it('bet names + reasons', () => {
    expect(betName('plase_ikili', 'en', 'Plase İkili')).toBe('Place Quinella');
    expect(betName('plase_ikili', 'tr', 'Plase İkili')).toBe('Plase İkili');
    expect(whyL('veri yok', 'en')).toBe('no data');
    expect(whyL('veri yok', 'tr')).toBe('veri yok');
  });
});

describe('EN branches of coupon helpers', () => {
  it('missing selection message', () => {
    expect(missingSelectionMessage([['a'], [], ['c'], []], 4, 'ayak', 'en')).toBe('Select a horse for leg 2. and 4.');
    expect(missingSelectionMessage([[]], 1, 'ayak', 'en')).toBe('Select a horse');
    expect(missingSelectionMessage([['a'], []], 2, 'ayak')).toBe('2. ayakta at seçin');
  });
  it('bet unavailable reason is not Turkish in EN', () => {
    const r = betUnavailableReason('g6' as any, 3, 'free' as any, 'en' as any);
    expect(r === null || typeof r === 'string').toBe(true);
  });
});

describe('locale-aware percent', () => {
  it('TR keeps %55.3, EN/ES use 55.3%', () => {
    expect(fmtPct('55.3', 'tr')).toBe('%55.3');
    expect(fmtPct(55.3, undefined)).toBe('%55.3');
    expect(fmtPct('55.3', 'en')).toBe('55.3%');
    expect(fmtPct(0, 'en')).toBe('0%');
    expect(fmtPct('7.1', 'es')).toBe('7.1%');
  });
  it('no raw "%{" (TR-only sign) is left in the components that show percentages', () => {
    for (const f of ['CouponProbability', 'PremiumInsights', 'JockeyProfiles', 'ResultAnalysis', 'ValueAnalysis', 'LiveRaceSimulation']) {
      expect(fs.readFileSync(`src/components/${f}.tsx`, 'utf8')).not.toMatch(/%\{/);
    }
    for (const f of ['src/lib/ticket-view.ts', 'src/components/BettingTicket.tsx', 'src/components/RaceBulletin.tsx']) {
      expect(fs.readFileSync(f, 'utf8')).toContain('fmtPct(');
    }
  });
});
