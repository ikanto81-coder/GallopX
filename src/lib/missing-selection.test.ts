import { describe, it, expect } from 'vitest';
import { joinTrList, missingSlotNumbers, missingSelectionMessage } from './missing-selection';

describe('joinTrList', () => {
  it('joins with ve and commas in Turkish list style', () => {
    expect(joinTrList([])).toBe('');
    expect(joinTrList(['2.'])).toBe('2.');
    expect(joinTrList(['2.', '4.'])).toBe('2. ve 4.');
    expect(joinTrList(['2.', '3.', '4.'])).toBe('2., 3. ve 4.');
  });
});

describe('missingSelectionMessage', () => {
  it('is silent when every slot has a horse', () => {
    expect(missingSelectionMessage([['a'], ['b']], 2, 'ayak')).toBeNull();
    expect(missingSlotNumbers([['a'], ['b']], 2)).toEqual([]);
  });
  it('names a single empty multi-leg slot as ayak', () => {
    expect(missingSelectionMessage([['a'], []], 2, 'ayak')).toBe('2. ayakta at seçin');
  });
  it('names two empty legs with ve', () => {
    expect(missingSelectionMessage([[], ['x'], []], 3, 'ayak')).toBe('1. ve 3. ayakta at seçin');
  });
  it('names more than two empty legs', () => {
    expect(missingSelectionMessage([[], [], ['x'], []], 4, 'ayak')).toBe('1., 2. ve 4. ayakta at seçin');
  });
  it('uses sıra for ordered bet types', () => {
    expect(missingSelectionMessage([['a'], []], 2, 'sıra')).toBe('2. sırada at seçin');
    expect(missingSelectionMessage([[], []], 2, 'sıra')).toBe('1. ve 2. sırada at seçin');
  });
  it('uses a short prompt for a single unordered slot (Ganyan/Plase/İkili)', () => {
    expect(missingSelectionMessage([[]], 1, 'ayak')).toBe('At seçin');
    expect(missingSelectionMessage(undefined, 1, 'ayak')).toBe('At seçin');
  });
  it('treats a missing sel row as empty', () => {
    expect(missingSelectionMessage([['a']], 3, 'ayak')).toBe('2. ve 3. ayakta at seçin');
  });
});
