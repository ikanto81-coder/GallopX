import { describe, it, expect } from 'vitest';
import { resolveMode, blendProbs } from './analysis-modes';
describe('analysis modes', () => {
  it('free: Basit only', () => {
    expect(resolveMode('free').mode).toBe('basit'); expect(resolveMode('free', 'dengeli').denied).toBe(true); expect(resolveMode('free', 'derin').denied).toBe(true); expect(resolveMode('free', 'basit').denied).toBe(false);
  });
  it('standard: Basit + Dengeli, no Derin, no motor', () => {
    expect(resolveMode('standard', 'dengeli').motor).toBe('karma'); expect(resolveMode('standard', 'basit').denied).toBe(false);
    expect(resolveMode('standard', 'derin').denied).toBe(true); expect(resolveMode('standard', 'basit', 'agf').denied).toBe(true);
  });
  it('premium: all modes + motor override', () => {
    expect(resolveMode('premium', 'basit').sims).toBe(5000);
    const d = resolveMode('premium', 'derin', 'form'); expect(d.sims).toBe(50000); expect(d.motor).toBe('form'); expect(d.motorOverridden).toBe(true); expect(d.showRest).toBe(true);
    expect(resolveMode('premium', 'bogus').mode).toBe('dengeli');
  });
  it('blend is a normalised mean', () => { const b = blendProbs([0.6, 0.4], [0.2, 0.8]); expect(b[0]).toBeCloseTo(0.4); expect(b[0] + b[1]).toBeCloseTo(1); });
});
