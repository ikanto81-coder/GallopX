/**
 * Yarış çarpıştırıcı sesleri (Web Audio). Lisanslar: public/sounds/race/SOUNDS-LICENSES.md
 * - Tarayıcı autoplay kuralları: AudioContext ilk kullanıcı jestinde (pointerdown/touchend/keydown) açılır (iOS/Android Chrome).
 * - Ses tercihi localStorage'da ('gx-race-sound' = 'on' | 'off'); varsayılan açık.
 */
export type RaceSoundName = 'callToPost' | 'gateOpen' | 'neigh' | 'gallop';

export const RACE_SOUND_URLS: Record<RaceSoundName, string> = {
  callToPost: '/sounds/race/call-to-post.mp3',
  gateOpen: '/sounds/race/gate-open.mp3',
  neigh: '/sounds/race/neigh.mp3',
  gallop: '/sounds/race/gallop-loop.mp3',
};

export const SOUND_PREF_KEY = 'gx-race-sound';

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

export function readSoundPref(storage?: StorageLike | null): boolean {
  try {
    const v = storage?.getItem(SOUND_PREF_KEY);
    return v !== 'off';
  } catch {
    return true;
  }
}

export function writeSoundPref(enabled: boolean, storage?: StorageLike | null): void {
  try {
    storage?.setItem(SOUND_PREF_KEY, enabled ? 'on' : 'off');
  } catch {
    /* private mode vb. — yoksay */
  }
}

/** Başlat'a basınca çalan sıra (saniye cinsinden gecikme). */
export const START_SEQUENCE: { name: RaceSoundName; at: number; gain: number; loop?: boolean }[] = [
  { name: 'gateOpen', at: 0, gain: 0.9 },
  { name: 'neigh', at: 0.45, gain: 0.7 },
  { name: 'gallop', at: 0.35, gain: 0.55, loop: true },
];

type Ctx = AudioContext;
type CtxFactory = () => Ctx | null;

const defaultFactory: CtxFactory = () => {
  if (typeof window === 'undefined') return null;
  const C = (window as any).AudioContext || (window as any).webkitAudioContext;
  return C ? new C() : null;
};

export class RaceSoundEngine {
  enabled: boolean;
  private ctx: Ctx | null = null;
  private master: GainNode | null = null;
  private buffers = new Map<RaceSoundName, AudioBuffer>();
  private loading: Promise<void> | null = null;
  private oneShots = new Set<AudioBufferSourceNode>();
  /** Açılışta autoplay engellendiyse borazan ilk jestte çalsın. */
  private introPending = false;
  private loop: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
  private unlockBound = () => { void this.unlock(); };
  private listening = false;
  private loopGen = 0;
  private shotGen = 0;

  constructor(
    enabled = true,
    private factory: CtxFactory = defaultFactory,
    private fetcher: (url: string) => Promise<ArrayBuffer> = (u) => fetch(u).then((r) => r.arrayBuffer()),
  ) {
    this.enabled = enabled;
  }

  /** İlk kullanıcı jestinde sesi aç (mobil). */
  attachUnlockListeners(target: Pick<Document, 'addEventListener' | 'removeEventListener'> | null = typeof document !== 'undefined' ? document : null) {
    if (!target || this.listening) return;
    this.listening = true;
    for (const ev of ['pointerdown', 'touchend', 'keydown']) target.addEventListener(ev, this.unlockBound, { passive: true } as any);
  }

  detachUnlockListeners(target: Pick<Document, 'addEventListener' | 'removeEventListener'> | null = typeof document !== 'undefined' ? document : null) {
    if (!target || !this.listening) return;
    this.listening = false;
    for (const ev of ['pointerdown', 'touchend', 'keydown']) target.removeEventListener(ev, this.unlockBound);
  }

  private ensureCtx(): Ctx | null {
    if (this.ctx) return this.ctx;
    try {
      this.ctx = this.factory();
    } catch {
      this.ctx = null;
    }
    if (this.ctx) {
      this.master = this.ctx.createGain();
      this.master.gain.value = 1;
      this.master.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  get isRunning(): boolean {
    return !!this.ctx && this.ctx.state === 'running';
  }

  /** Jest içinde çağrılmalı (iOS): context resume + sessiz buffer ile kilidi aç. */
  async unlock(): Promise<boolean> {
    if (!this.enabled) return false;
    const ctx = this.ensureCtx();
    if (!ctx) return false;
    try {
      if (ctx.state !== 'running') {
        const p = ctx.resume();
        // iOS: aynı jestte sessiz bir kaynak başlat
        const b = ctx.createBuffer(1, 1, 22050);
        const s = ctx.createBufferSource();
        s.buffer = b;
        s.connect(ctx.destination);
        s.start(0);
        await p;
      }
    } catch {
      /* yoksay */
    }
    void this.preload();
    const running = (ctx.state as string) === 'running';
    if (running) {
      this.detachUnlockListeners();
      if (this.introPending) {
        this.introPending = false;
        void this.play('callToPost', 0.8);
      }
    }
    return running;
  }

  preload(): Promise<void> {
    const ctx = this.ensureCtx();
    if (!ctx) return Promise.resolve();
    if (!this.loading) {
      this.loading = Promise.all(
        (Object.keys(RACE_SOUND_URLS) as RaceSoundName[]).map(async (n) => {
          try {
            const data = await this.fetcher(RACE_SOUND_URLS[n]);
            const buf = await new Promise<AudioBuffer>((res, rej) => {
              const r = ctx.decodeAudioData(data, res, rej);
              if (r && typeof (r as any).then === 'function') (r as Promise<AudioBuffer>).then(res, rej);
            });
            this.buffers.set(n, buf);
          } catch {
            /* ses yüklenemedi — sessiz devam */
          }
        }),
      ).then(() => undefined);
    }
    return this.loading;
  }

  /** Context çalışmıyorsa (autoplay engeli) false döner, hiç ses çalmaz. */
  async play(name: RaceSoundName, gain = 1, delaySec = 0): Promise<boolean> {
    if (!this.enabled) return false;
    const ctx = this.ensureCtx();
    if (!ctx || ctx.state !== 'running') return false;
    const gen = this.shotGen;
    await this.preload();
    const buf = this.buffers.get(name);
    if (!buf || !this.enabled || !this.master || gen !== this.shotGen) return false;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(g);
    g.connect(this.master);
    src.onended = () => this.oneShots.delete(src);
    this.oneShots.add(src);
    src.start(ctx.currentTime + Math.max(0, delaySec));
    return true;
  }

  async startLoop(name: RaceSoundName, gain = 0.5, delaySec = 0, fadeSec = 0.4): Promise<boolean> {
    if (!this.enabled) return false;
    this.stopLoop(0);
    const ctx = this.ensureCtx();
    if (!ctx || ctx.state !== 'running') return false;
    const gen = this.loopGen;
    await this.preload();
    const buf = this.buffers.get(name);
    if (!buf || !this.enabled || !this.master || gen !== this.loopGen) return false;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    // MP3 encoder dolgusu: döngü sınırlarını biraz içeri al
    src.loopStart = Math.min(0.03, buf.duration / 4);
    src.loopEnd = Math.max(src.loopStart + 0.1, buf.duration - 0.03);
    const g = ctx.createGain();
    const t0 = ctx.currentTime + Math.max(0, delaySec);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, gain), t0 + fadeSec);
    src.connect(g);
    g.connect(this.master);
    src.start(t0, src.loopStart);
    this.loop = { src, gain: g };
    return true;
  }

  get looping(): boolean {
    return !!this.loop;
  }

  stopLoop(fadeSec = 0.5) {
    this.loopGen++;
    const l = this.loop;
    if (!l) return;
    this.loop = null;
    const ctx = this.ctx;
    try {
      if (ctx && fadeSec > 0) {
        const now = ctx.currentTime;
        l.gain.gain.cancelScheduledValues(now);
        l.gain.gain.setValueAtTime(Math.max(0.0001, l.gain.gain.value), now);
        l.gain.gain.exponentialRampToValueAtTime(0.0001, now + fadeSec);
        l.src.stop(now + fadeSec + 0.02);
      } else {
        l.src.stop();
      }
    } catch {
      /* zaten durmuş */
    }
  }

  stopAll() {
    this.shotGen++;
    for (const s of this.oneShots) {
      try { s.stop(); } catch { /* */ }
    }
    this.oneShots.clear();
    this.stopLoop(0);
  }

  /**
   * Simülasyon açılışı: borazan (call to post). Context hazır değilse ilk jeste ertelenir;
   * 'maxWaitMs' içinde açılmazsa bekleyen resume sonradan borazan çalmaz.
   */
  async playIntro(maxWaitMs = 600): Promise<boolean> {
    if (!this.enabled) return false;
    const ctx = this.ensureCtx();
    if (!ctx) return false;
    if (ctx.state !== 'running') {
      try { void ctx.resume(); } catch { /* */ }
      await new Promise((r) => setTimeout(r, Math.min(maxWaitMs, 600)));
    }
    if (ctx.state !== 'running') {
      this.introPending = true;
      return false;
    }
    return this.play('callToPost', 0.8);
  }

  /** Sekme gizlenince tüm sesi duraklat, dönünce devam et. */
  setHidden(hidden: boolean) {
    const ctx = this.ctx;
    if (!ctx) return;
    try {
      if (hidden && ctx.state === 'running') void ctx.suspend();
      else if (!hidden && this.enabled && ctx.state === 'suspended') void ctx.resume();
    } catch { /* */ }
  }

  /** Başlat: kapı açılışı + kişneme + dörtnala döngüsü. */
  async playStartSequence(): Promise<boolean> {
    if (!this.enabled) return false;
    this.introPending = false;
    this.stopAll(); // borazan çalıyorsa kes
    const ok = await this.unlock();
    if (!ok) return false;
    for (const s of START_SEQUENCE) {
      if (s.loop) void this.startLoop(s.name, s.gain, s.at);
      else void this.play(s.name, s.gain, s.at);
    }
    return true;
  }

  setEnabled(on: boolean) {
    this.enabled = on;
    if (!on) {
      this.introPending = false;
      this.stopAll();
    }
  }

  dispose() {
    this.stopAll();
    this.detachUnlockListeners();
    try { void this.ctx?.close(); } catch { /* */ }
    this.ctx = null;
    this.master = null;
    this.buffers.clear();
    this.loading = null;
  }
}
