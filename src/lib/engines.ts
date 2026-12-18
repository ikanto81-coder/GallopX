// Premium engines + "Dinlenme / yük göstergesi" (rest/load indicator). Pure functions; shared by server and backtest.
export type EngineId = 'harville' | 'agf' | 'form';
export interface HistRun { date: string; finish: number | null; distance: number | null; field: number }
export interface RestLoad { daysSinceLast: number | null; runs30: number; runs60: number; distanceChangeM: number | null; lastDistance: number | null; workouts: null }

const dayNum = (yyyymmdd: string) => Date.UTC(+yyyymmdd.slice(0, 4), +yyyymmdd.slice(4, 6) - 1, +yyyymmdd.slice(6, 8)) / 864e5;

/** Rest/load from runs strictly BEFORE `date` (no leakage). Workouts (idman) not in TJK result pages -> null. */
export function restLoad(runs: HistRun[], date: string, distance: number | null): RestLoad {
  const d = dayNum(date);
  const prior = runs.filter((r) => dayNum(r.date) < d).sort((a, b) => a.date.localeCompare(b.date));
  const last = prior[prior.length - 1];
  const within = (n: number) => prior.filter((r) => d - dayNum(r.date) <= n).length;
  return {
    daysSinceLast: last ? d - dayNum(last.date) : null,
    runs30: within(30), runs60: within(60),
    lastDistance: last?.distance ?? null,
    distanceChangeM: last?.distance && distance ? distance - last.distance : null,
    workouts: null,
  };
}

/** Market prob from AGF %, fallback 1/ganyan, fallback uniform. */
export function marketProbs(h: { agf?: number | null; gny?: number | null }[]): number[] {
  const n = h.length || 1;
  let raw = h.map((x) => (x.agf && x.agf > 0 ? x.agf : 0));
  if (raw.filter((v) => v > 0).length < Math.max(2, n / 2)) raw = h.map((x) => (x.gny && x.gny > 0 ? 1 / x.gny : 0));
  const s = raw.reduce((a, b) => a + b, 0);
  if (s <= 0) return h.map(() => 1 / n);
  const floor = 0.005;
  const p = raw.map((v) => Math.max(floor, v / s));
  const t = p.reduce((a, b) => a + b, 0);
  return p.map((v) => v / t);
}

/** Form score in [0,1] from recent finishes (1 = won); TJK Son6 digits ('0' = 10+). null if no runs. */
export function formScore(finishes: number[]): number | null {
  const f = finishes.filter((x) => Number.isFinite(x) && x > 0).slice(-6);
  if (!f.length) return null;
  return f.reduce((s, x) => s + (1 - (Math.min(x, 10) - 1) / 9), 0) / f.length;
}
export function parseLastSix(s?: string | null): number[] {
  return String(s || '').replace(/[^0-9]/g, '').split('').map((c) => (c === '0' ? 10 : +c));
}

/** Features for the conditional-logit engines. */
export function features(kind: 'form' | 'rest', mkt: number, form: number | null, rl: RestLoad | null): number[] {
  const base = [Math.log(mkt)];
  if (kind === 'form') return [...base, form ?? 0.5, form == null ? 1 : 0];
  const ds = rl?.daysSinceLast;
  return [...base,
    ds == null ? 0 : Math.log1p(Math.min(ds, 365)) / 6, ds == null ? 1 : 0,
    (rl?.runs30 ?? 0) / 4, rl?.distanceChangeM == null ? 0 : Math.abs(rl.distanceChangeM) / 1000];
}
export function softmax(xs: number[][], w: number[]): number[] {
  const z = xs.map((x) => x.reduce((s, v, i) => s + v * (w[i] ?? 0), 0));
  const m = Math.max(...z); const e = z.map((v) => Math.exp(v - m)); const s = e.reduce((a, b) => a + b, 0);
  return e.map((v) => v / s);
}
/** Fit conditional logit (softmax within race) by gradient ascent + small L2. races: [{X, winner index}] */
export function fitCondLogit(races: { X: number[][]; win: number }[], dim: number, iters = 400, lr = 0.5, l2 = 1e-3): number[] {
  const w = new Array(dim).fill(0); w[0] = 1;
  for (let it = 0; it < iters; it++) {
    const g = new Array(dim).fill(0);
    for (const r of races) {
      const p = softmax(r.X, w);
      for (let j = 0; j < dim; j++) { let e = 0; for (let k = 0; k < p.length; k++) e += p[k] * r.X[k][j]; g[j] += r.X[r.win][j] - e; }
    }
    for (let j = 0; j < dim; j++) w[j] += lr * (g[j] / races.length - l2 * (j === 0 ? w[j] - 1 : w[j]));
  }
  return w;
}

/** Weights fitted on the TR backtest train split (see qa/premium-v3-20261013/backtest.ts). */
export const FORM_WEIGHTS = [0.924, 0.373, -0.115];
export const ENGINE_LABELS: Record<EngineId, { tr: string; desc: string }> = {
  harville: { tr: 'İstatistiksel (Harville)', desc: 'AGF + ganyan piyasa olasılığı, AGF yoksa yedek puanlama; ilk 3 Harville yöntemi.' },
  agf: { tr: 'AGF ağırlıklı', desc: 'Yalnızca AGF yüzdesi (yoksa ganyan) normalize edilir.' },
  form: { tr: 'Form ağırlıklı', desc: 'AGF piyasa olasılığı + son 6 yarış derecesi; ağırlıklar geçmiş günlerde öğrenildi.' },
};
