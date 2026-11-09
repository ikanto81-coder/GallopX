import { describe, it, expect } from 'vitest';
import { paidPlanClickAction } from './preorder-ui';

const PAID = ['standard', 'standard_annual', 'premium', 'premium_annual', 'lifetime'];

describe('paidPlanClickAction (SALES_ENABLED=false)', () => {
  it('every paid plan → pre-registration, Google opens when logged out', () => {
    for (const p of PAID) {
      expect(paidPlanClickAction(p, false, false)).toEqual({ kind: 'preorder', openGoogle: true });
      expect(paidPlanClickAction(p, false, true)).toEqual({ kind: 'preorder', openGoogle: false });
    }
  });
  it('never reaches checkout unless the server explicitly reports salesEnabled=true', () => {
    for (const p of PAID) expect(paidPlanClickAction(p, undefined as any, false).kind).toBe('preorder');
    expect(paidPlanClickAction('premium', true, true)).toEqual({ kind: 'checkout' });
  });
  it('free plan is untouched', () => {
    expect(paidPlanClickAction('free', false, false)).toEqual({ kind: 'free' });
  });
});
