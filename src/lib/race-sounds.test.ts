import { describe, it, expect, vi } from 'vitest';
import { readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import {
  RaceSoundEngine,
  readSoundPref,
  writeSoundPref,
  SOUND_PREF_KEY,
  RACE_SOUND_URLS,
  START_SEQUENCE,
} from './race-sounds';

function memStorage() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
}

class FakeParam {
  value = 1;
  setValueAtTime(v: number) { this.value = v; }
  exponentialRampToValueAtTime(v: number) { this.value = v; }
  cancelScheduledValues() {}
}
class FakeNode { connect() {} }
class FakeSource extends FakeNode {
  buffer: any = null; loop = false; loopStart = 0; loopEnd = 0;
  started: number[] = []; stopped = false; onended: any = null;
  start(t = 0) { this.started.push(t); }
  stop() { this.stopped = true; }
}
class FakeCtx {
  state: 'suspended' | 'running' | 'closed';
  currentTime = 0;
  destination = new FakeNode();
  sources: FakeSource[] = [];
  constructor(public allowResume = true) { this.state = 'suspended'; }
  createGain() { const n: any = new FakeNode(); n.gain = new FakeParam(); return n; }
  createBuffer() { return { duration: 0 }; }
  createBufferSource() { const s = new FakeSource(); this.sources.push(s); return s; }
  resume() { if (this.allowResume) this.state = 'running'; return Promise.resolve(); }
  suspend() { this.state = 'suspended'; return Promise.resolve(); }
  close() { this.state = 'closed'; return Promise.resolve(); }
  decodeAudioData(_d: ArrayBuffer, ok: (b: any) => void) { const b = { duration: 4.5, tag: _d }; ok(b); return Promise.resolve(b); }
}

function engine(allowResume = true, enabled = true) {
  const ctx = new FakeCtx(allowResume);
  const fetcher = vi.fn(async (u: string) => new TextEncoder().encode(u).buffer as ArrayBuffer);
  const eng = new RaceSoundEngine(enabled, () => ctx as any, fetcher);
  return { ctx, eng, fetcher };
}
const real = (ctx: FakeCtx) => ctx.sources.filter((s) => s.buffer && s.buffer.duration > 0);

describe('race sound prefs', () => {
  it('defaults to on and persists toggles', () => {
    const st = memStorage();
    expect(readSoundPref(st)).toBe(true);
    writeSoundPref(false, st);
    expect(st.m.get(SOUND_PREF_KEY)).toBe('off');
    expect(readSoundPref(st)).toBe(false);
    writeSoundPref(true, st);
    expect(readSoundPref(st)).toBe(true);
  });
  it('survives missing/throwing storage', () => {
    expect(readSoundPref(null)).toBe(true);
    const bad = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); } };
    expect(readSoundPref(bad)).toBe(true);
    expect(() => writeSoundPref(false, bad)).not.toThrow();
  });
});

describe('RaceSoundEngine', () => {
  it('start sequence: gate + neigh one-shots and a looping gallop', async () => {
    const { ctx, eng } = engine();
    expect(await eng.playStartSequence()).toBe(true);
    await new Promise((r) => setTimeout(r, 0));
    const srcs = real(ctx);
    expect(srcs.length).toBe(START_SEQUENCE.length);
    const loops = srcs.filter((s) => s.loop);
    expect(loops.length).toBe(1);
    expect(loops[0].loopEnd).toBeGreaterThan(loops[0].loopStart);
    expect(eng.looping).toBe(true);
  });

  it('stops the gallop loop at race end and everything on stopAll/dispose', async () => {
    const { ctx, eng } = engine();
    await eng.playStartSequence();
    await new Promise((r) => setTimeout(r, 0));
    const loop = real(ctx).find((s) => s.loop)!;
    eng.stopLoop(0.5);
    expect(loop.stopped).toBe(true);
    expect(eng.looping).toBe(false);
    await eng.playStartSequence();
    await new Promise((r) => setTimeout(r, 0));
    eng.dispose();
    expect(real(ctx).every((s) => s.stopped || !s.loop)).toBe(true);
    expect(ctx.state).toBe('closed');
  });

  it('a loop requested then cancelled before buffers load never starts', async () => {
    const { ctx, eng } = engine();
    await eng.unlock();
    const p = eng.startLoop('gallop');
    eng.stopLoop(0);
    expect(await p).toBe(false);
    expect(eng.looping).toBe(false);
    expect(real(ctx).some((s) => s.loop)).toBe(false);
  });

  it('plays nothing when disabled, and toggling off stops the loop', async () => {
    const off = engine(true, false);
    expect(await off.eng.playStartSequence()).toBe(false);
    expect(real(off.ctx).length).toBe(0);

    const { eng } = engine();
    await eng.playStartSequence();
    await new Promise((r) => setTimeout(r, 0));
    eng.setEnabled(false);
    expect(eng.looping).toBe(false);
  });

  it('autoplay blocked: intro is deferred to the first user gesture', async () => {
    const { ctx, eng } = engine(false);
    expect(await eng.playIntro(0)).toBe(false);
    expect(real(ctx).length).toBe(0);
    ctx.allowResume = true; // kullanıcı jesti
    expect(await eng.unlock()).toBe(true);
    await new Promise((r) => setTimeout(r, 0));
    expect(real(ctx).length).toBe(1);
  });

  it('Başlat cancels a pending intro (no bugle over the gate)', async () => {
    const { ctx, eng } = engine(false);
    await eng.playIntro(0);
    ctx.allowResume = true;
    await eng.playStartSequence();
    await new Promise((r) => setTimeout(r, 0));
    expect(real(ctx).length).toBe(START_SEQUENCE.length);
  });

  it('unlock listeners attach once and detach after unlock', async () => {
    const { eng } = engine();
    const add = vi.fn(); const remove = vi.fn();
    const target = { addEventListener: add, removeEventListener: remove } as any;
    eng.attachUnlockListeners(target);
    eng.attachUnlockListeners(target);
    expect(add).toHaveBeenCalledTimes(3);
    eng.detachUnlockListeners(target);
    expect(remove).toHaveBeenCalledTimes(3);
  });
});

describe('bundled sound files', () => {
  it('exist, are small, and are listed in SOUNDS-LICENSES.md', () => {
    const lic = readFileSync(path.resolve(__dirname, '../../public/sounds/race/SOUNDS-LICENSES.md'), 'utf8');
    for (const url of Object.values(RACE_SOUND_URLS)) {
      const f = path.resolve(__dirname, '../../public', url.replace(/^\//, ''));
      const size = statSync(f).size;
      expect(size).toBeGreaterThan(1000);
      expect(size).toBeLessThan(150_000);
      expect(lic).toContain(path.basename(f));
    }
  });
});
