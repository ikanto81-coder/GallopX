import { describe, it, expect } from 'vitest';
import fs from 'fs'; import os from 'os'; import path from 'path';
import { rollover, canCall, record, costOf, BudgetStore, MAX_CALL_COST_USD, sanitizeCommentary, commentaryPrompt } from './llm-budget';
const t = (s: string) => new Date(s);
describe('llm budget limiter', () => {
  it('cost = tokens x listed price (thinking counted as output)', () => {
    expect(costOf({ promptTokenCount: 1_000_000, candidatesTokenCount: 500_000, thoughtsTokenCount: 500_000 }).usd).toBeCloseTo(0.30 + 2.50, 6);
    expect(costOf(undefined).usd).toBe(MAX_CALL_COST_USD);
  });
  it('blocks when the next worst-case call would exceed $5', () => {
    let s = rollover(null, t('2026-10-13T10:00:00Z'));
    s = { ...s, spentUsd: 5 - MAX_CALL_COST_USD / 2 };
    expect(canCall(s)).toEqual({ ok: false, reason: 'monthly_limit' });
    expect(canCall({ ...s, spentUsd: 4 })).toEqual({ ok: true });
  });
  it('never exceeds limit: loop of max-cost calls stops at <= $5', () => {
    let s = rollover(null, t('2026-10-13T10:00:00Z')); let n = 0;
    while (canCall(s, { dailyCap: 1e9 }).ok) { s = record(s, { promptTokenCount: 2000, candidatesTokenCount: 1000 }); n++; }
    expect(s.spentUsd).toBeLessThanOrEqual(5); expect(n).toBeGreaterThan(1000);
  });
  it('daily cap and reset at TR midnight; month reset', () => {
    let s = rollover(null, t('2026-10-13T10:00:00Z'));
    s = { ...s, callsToday: 60 };
    expect(canCall(s)).toEqual({ ok: false, reason: 'daily_cap' });
    const next = rollover(s, t('2026-10-13T21:30:00Z')); // 00:30 TR 14.10
    expect(next.callsToday).toBe(0); expect(next.month).toBe('2026-10');
    const nov = rollover({ ...s, spentUsd: 5 }, t('2026-10-31T21:05:00Z')); // 01.11 00:05 TR
    expect(nov.month).toBe('2026-11'); expect(nov.spentUsd).toBe(0);
  });
  it('persists across restarts', () => {
    const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'llm')), 'b.json');
    const st = new BudgetStore(f); st.save(record(st.load(), { promptTokenCount: 100, candidatesTokenCount: 50 }));
    expect(new BudgetStore(f).load().calls).toBe(1);
  });
  it('commentary guard rejects guarantees; prompt forbids them', () => {
    expect(sanitizeCommentary('Bu at kesin kazanır, banko!')).toBeNull();
    expect(sanitizeCommentary('AGF dağılımı dengeli, belirsizlik yüksek.')).toBeTruthy();
    expect(commentaryPrompt({}, [])).toMatch(/garanti/);
  });
});
