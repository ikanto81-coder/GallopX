import { describe, it, expect } from 'vitest';
import { resolveAdRender, slotForVariant, canRenderAdSense, type AdSenseConfig } from './adsense';

const full: AdSenseConfig = { clientId: 'ca-pub-0000000000000000', slotBanner: '111', slotInline: '222', slotTop: '333', slotBottom: '' };

describe('ad slot gating', () => {
  it('renders nothing without config', () => {
    expect(resolveAdRender({ plan: 'free', cfg: null, variant: 'top' })).toBe('none');
    expect(resolveAdRender({ plan: 'free', cfg: { clientId: 'x', slotBanner: '', slotInline: '' }, variant: 'inline' })).toBe('none');
  });
  it('shows for free/guest with config', () => {
    expect(resolveAdRender({ plan: 'free', cfg: full, variant: 'top' })).toBe('real');
    expect(resolveAdRender({ plan: undefined, cfg: full, variant: 'inline', preview: true })).toBe('preview');
  });
  it('hidden for admin and paid plans', () => {
    expect(resolveAdRender({ plan: 'free', isAdmin: true, cfg: full, variant: 'top' })).toBe('none');
    for (const p of ['standard', 'premium', 'lifetime']) expect(resolveAdRender({ plan: p, cfg: full, variant: 'bottom' })).toBe('none');
  });
  it('top/bottom fall back to banner slot', () => {
    expect(slotForVariant(full, 'top')).toBe('333');
    expect(slotForVariant(full, 'bottom')).toBe('111');
    expect(canRenderAdSense({ clientId: 'x', slotBanner: '', slotInline: '9' }, 'bottom')).toBe(false);
  });
});
