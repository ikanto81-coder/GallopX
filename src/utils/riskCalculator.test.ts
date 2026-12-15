import { describe, it, expect } from 'vitest';
import { calculateRisk, formRuns, dataConfidence } from './riskCalculator';

const t = (k: string) => k;
const base: any = { id: 'tjk_h_1', name: 'X', age: 4, jockey: 'A', trainer: 'B', weight: 56, preferredTrack: 'good', preferredTrackType: 'Kum', history: [], imageUrl: '', gallops: [], condition: {}, bettingHistory: {} };

describe('riskCalculator (gerçek veri)', () => {
  it('veri yoksa noData ve sabit sahte değer üretmez', () => {
    const a = calculateRisk({ ...base }, 'all', 'all', t);
    expect(a.noData).toBe(true);
    expect(a.confidenceScore).toBe(0);
    expect(a.dataSource).toBe('none');
  });
  it('TJK Son6 kullanılır: sağdaki en yeni yarış', () => {
    const r = formRuns({ history: [], lastSix: '890211' });
    expect(r.source).toBe('lastSix');
    expect(r.runs.map((x) => x.position)).toEqual([1, 1, 2, 10, 9, 8]);
  });
  it('iyi form düşük risk, kötü form yüksek risk; güven veri miktarıyla artar', () => {
    const good = calculateRisk({ ...base, lastSix: '121211', agf: 20 }, 'all', 'all', t);
    const bad = calculateRisk({ ...base, lastSix: '908070' }, 'all', 'all', t);
    expect(good.noData).toBe(false);
    expect(good.riskScore).toBeLessThan(bad.riskScore);
    expect(good.confidenceScore).toBeGreaterThan(calculateRisk({ ...base, lastSix: '1' }, 'all', 'all', t).confidenceScore);
    expect(dataConfidence(0, true)).toBe(0);
  });
  it('mesafe/pist bilinmeyen koşularla mesafe uyumsuzluğu uydurulmaz', () => {
    const a = calculateRisk({ ...base, lastSix: '333' }, 1400, 'Kum', t);
    expect(a.explanation.cons.join(' ')).not.toMatch(/calcRule\.(distCon|trackCon)/);
  });
});
