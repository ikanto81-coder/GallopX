import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const src = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../components/CouponProbability.tsx'),
  'utf8',
);

describe('missing-selection warning is rendered once', () => {
  it('keeps a single visible copy of missingMsg (the aria-describedby line under Hesapla)', () => {
    expect(src).toContain("id=\"cp-sel-missing\"");
    expect(src).toContain('data-testid="cp-sel-missing"');
    expect(src).toContain('{missingMsg}');
    // The text itself is output only in the button-adjacent paragraph, not in the result slot.
    const textOut = src.match(/\{missingMsg\}/g) || [];
    expect(textOut).toHaveLength(1);
    expect(src).not.toMatch(/cp-sel-missing-slot/);
    expect(src).toContain('data-testid="cp-result-empty"');
    expect(src).toContain('data-testid="cp-result-stale"');
  });
});
