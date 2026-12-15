/** 'Değerli Sürpriz' — conditional-logit win model + value (model P × ganyan > 1) selection + 'Analiz bilgisi' helpers.
 *  Weights/stats come from scripts/backtest-value.ts (real TJK results/dividends). Never fabricate numbers: missing → null. */
export const LIVE_FEATURES = ['logMarket', 'agfVsOdds', 'weightDiff', 'ageDiff'];
export interface LiveIn { odds?: number | null; agf?: number | null; weight?: number | null; age?: number | null }

const norm = (xs: (number | null)[]) => { const s = xs.reduce<number>((a, b) => a + (b ?? 0), 0); return xs.map((x) => (x != null && s > 0 ? x / s : null)); };
export function liveFeatureRows(hs: LiveIn[]): number[][] {
  const n = hs.length || 1;
  const pOdds = norm(hs.map((h) => (h.odds && h.odds > 1 ? 1 / h.odds : null)));
  const pAgf = norm(hs.map((h) => (h.agf != null && h.agf >= 0 ? h.agf + 0.5 : null)));
  const ws = hs.map((h) => h.weight).filter((x): x is number => x != null); const wM = ws.length ? ws.reduce((a, b) => a + b, 0) / ws.length : 0;
  const as = hs.map((h) => h.age).filter((x): x is number => x != null); const aM = as.length ? as.reduce((a, b) => a + b, 0) / as.length : 0;
  return hs.map((h, i) => {
    const m = pOdds[i] ?? pAgf[i] ?? 1 / n;
    const lm = Math.log(Math.max(m, 1e-4));
    const ag = pOdds[i] != null && pAgf[i] != null ? Math.log(Math.max(pAgf[i]!, 1e-4)) - lm : 0;
    return [lm, ag, h.weight != null ? (h.weight - wM) / 2 : 0, h.age != null ? h.age - aM : 0];
  });
}
export function softmaxScores(X: number[][], w: number[]): number[] {
  const s = X.map((x) => x.reduce((a, v, k) => a + v * (w[k] ?? 0), 0)); const mx = Math.max(...s); const e = s.map((v) => Math.exp(v - mx)); const t = e.reduce((a, b) => a + b, 0);
  return e.map((v) => v / t);
}
/** Conditional logit (multinomial over runners in a race), gradient descent with L2. Deterministic. */
export function fitConditionalLogit(data: { X: number[][]; y: number }[], o: { l2?: number; iters?: number; lr?: number } = {}): number[] {
  const d = data[0]?.X[0]?.length || 0; const w = new Array(d).fill(0); if (d) w[0] = 1; const l2 = o.l2 ?? 0.01, lr = o.lr ?? 0.05;
  for (let it = 0; it < (o.iters ?? 1000); it++) {
    const g = new Array(d).fill(0);
    for (const { X, y } of data) { const p = softmaxScores(X, w); for (let k = 0; k < d; k++) { let e = 0; for (let j = 0; j < X.length; j++) e += p[j] * X[j][k]; g[k] += X[y][k] - e; } }
    for (let k = 0; k < d; k++) w[k] += lr * (g[k] / data.length - l2 * w[k]);
  }
  return w.map((x) => +x.toFixed(5));
}
/** Harville P(finish within top `depth`). */
export function harvillePlace(p: number[], depth: number): number[] {
  const n = p.length; const out = new Array(n).fill(0);
  const rec = (used: number[], prob: number, rem: number, k: number) => {
    if (k === depth || prob < 1e-9) return;
    for (let j = 0; j < n; j++) { if (used.includes(j)) continue; const q = rem > 0 ? p[j] / rem : 0; const pr = prob * q; out[j] += pr; rec([...used, j], pr, rem - p[j], k + 1); }
  };
  rec([], 1, p.reduce((a, b) => a + b, 0), 0); return out.map((x) => Math.min(1, x));
}
export interface ValuePick { idx: number; pWin: number; pPlace: number; odds: number; ev: number }
/** Value horses: not the model favourite, model P(win) × ganyan > 1+edge. Requires real odds (ganyan); AGF-only → none (EV not measurable). */
export function valuePicks(hs: LiveIn[], w: number[], edge = 0, maxOdds = 40): { probs: number[]; place: number[]; picks: ValuePick[]; reason?: string } {
  const p = softmaxScores(liveFeatureRows(hs), w); const place = harvillePlace(p, hs.length <= 7 ? 2 : 3);
  if (!hs.some((h) => h.odds && h.odds > 1)) return { probs: p, place, picks: [], reason: 'Ganyan oranı henüz yok; beklenen değer hesaplanamaz.' };
  const fav = p.indexOf(Math.max(...p));
  const picks = hs.map((h, i) => ({ idx: i, pWin: p[i], pPlace: place[i], odds: h.odds ?? 0, ev: (h.odds ?? 0) * p[i] }))
    .filter((x) => x.idx !== fav && x.odds > 1 && x.odds <= maxOdds && x.ev > 1 + edge).sort((a, b) => b.ev - a.ev);
  return { probs: p, place, picks, reason: picks.length ? undefined : 'Bu koşuda model × oran > 1 olan sürpriz at yok.' };
}
/** Field-size bucket from backtest stats. */
export function fieldBucket<T extends { minRunners: number; maxRunners: number }>(stats: T[], n: number): T | null { return stats.find((b) => n >= b.minRunners && n <= b.maxRunners) || null; }
export interface BetEV { betType: string; hitProb: number | null; avgPayout: number | null; cost: number; ev: number | null; reason?: string }
/** Expected profit per coupon = P(hit) × average real payout − cost. Missing data → ev null + reason. Ranked by ev (not payout). */
export function rankByEV(rows: BetEV[]): BetEV[] {
  return rows.map((r) => (r.hitProb == null ? { ...r, ev: null, reason: r.reason || 'Model olasılığı yok' } : r.avgPayout == null ? { ...r, ev: null, reason: r.reason || 'Gerçek ikramiye verisi yok' } : { ...r, ev: +(r.hitProb * r.avgPayout - r.cost).toFixed(3) }))
    .sort((a, b) => (b.ev ?? -Infinity) - (a.ev ?? -Infinity));
}

/** Countries where Kolay öneri / Değerli Sürpriz may run — config-driven by the backtest artifact (`countries`), default TR only. */
export function valuePickAllowed(country: string | undefined | null, cfg: { countries?: string[] } = {}): boolean {
  const list = (cfg.countries && cfg.countries.length ? cfg.countries : ['TR']).map((c) => c.toUpperCase());
  return list.includes(String(country || 'TR').toUpperCase());
}
