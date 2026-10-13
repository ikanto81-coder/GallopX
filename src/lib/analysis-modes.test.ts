import { describe, it, expect } from 'vitest';
import { resolveMode, blendProbs } from './analysis-modes';
describe('analysis modes', () => {
  it('non-premium is Basit only; other modes/motors are denied', () => {
    const r = resolveMode(false, 'derin', 'agf'); expect(r.mode).toBe('basit'); expect(r.motor).toBe('harville'); expect(r.denied).toBe(true); expect(r.showCommentary).toBe(false);
    expect(resolveMode(false, 'dengeli').denied).toBe(true); expect(resolveMode(false, 'basit').denied).toBe(false); expect(resolveMode(false).denied).toBe(false);
  });
  it('premium modes map to engine + sims; motor override', () => {
    expect(resolveMode(true, 'basit').motor).toBe('harville'); expect(resolveMode(true, 'basit').sims).toBe(5000);
    const d = resolveMode(true, 'derin', 'form'); expect(d.sims).toBe(50000); expect(d.motor).toBe('form'); expect(d.motorOverridden).toBe(true); expect(d.showRest).toBe(true);
    expect(resolveMode(true, 'bogus').mode).toBe('dengeli');
  });
  it('blend is a normalised mean', () => { const b = blendProbs([0.6, 0.4], [0.2, 0.8]); expect(b[0]).toBeCloseTo(0.4); expect(b[0] + b[1]).toBeCloseTo(1); });
});
