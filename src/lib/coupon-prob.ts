// Coupon hit probability (Monte Carlo over full finishing orders, Plackett–Luce/Harville sampling),
// coupon cost (TJK combinations × unit price) and a greedy target-probability optimizer.
// Pure functions; shared by server, tests and the calibration backtest.

export type BetType =
  | 'ganyan' | 'plase' | 'ikili' | 'sirali_ikili' | 'plase_ikili' | 'uclu' | 'tabela' | 'sirali_besli'
  | 'cifte' | 'g3' | 'g4' | 'g5' | 'g6' | 'g7';

export interface BetSpec { id: BetType; tr: string; legs: number; positions: number; ordered: boolean; unitTL: number; desc: string }
/** Unit prices: TJK "Bahisler" page (tjk.org/TR/Yarissever/Static/Page/Bahisler, fetched 2026-10-13). */
export const BET_SPECS: Record<BetType, BetSpec> = {
  ganyan: { id: 'ganyan', tr: 'Ganyan', legs: 1, positions: 1, ordered: false, unitTL: 1, desc: 'Seçilen atlardan biri birinci' },
  plase: { id: 'plase', tr: 'Plase', legs: 1, positions: 1, ordered: false, unitTL: 1, desc: 'Seçilen at ilk 2 (≤7 koşan) / ilk 3 (≥8 koşan) içinde' },
  ikili: { id: 'ikili', tr: 'İkili', legs: 1, positions: 1, ordered: false, unitTL: 1, desc: 'Seçilen atlardan ikisi sırasız ilk iki' },
  sirali_ikili: { id: 'sirali_ikili', tr: 'Sıralı İkili', legs: 1, positions: 2, ordered: true, unitTL: 1, desc: '1. ve 2. sırayı doğru sırayla bil' },
  plase_ikili: { id: 'plase_ikili', tr: 'Plase İkili', legs: 1, positions: 1, ordered: false, unitTL: 2, desc: 'Seçilen iki at sırasız ilk 3 içinde' },
  uclu: { id: 'uclu', tr: 'Sıralı Üçlü', legs: 1, positions: 3, ordered: true, unitTL: 2, desc: 'İlk üçü doğru sırayla bil' },
  tabela: { id: 'tabela', tr: 'Tabela (Dörtlü)', legs: 1, positions: 4, ordered: true, unitTL: 1.5, desc: 'İlk dördü doğru sırayla bil' },
  sirali_besli: { id: 'sirali_besli', tr: 'Sıralı Beşli', legs: 1, positions: 5, ordered: true, unitTL: 1.25, desc: 'İlk beşi doğru sırayla bil' },
  cifte: { id: 'cifte', tr: 'Çifte', legs: 2, positions: 1, ordered: false, unitTL: 1, desc: 'Ardışık 2 koşunun birincileri' },
  g3: { id: 'g3', tr: "3'lü Ganyan", legs: 3, positions: 1, ordered: false, unitTL: 2, desc: '3 koşunun birincileri' },
  g4: { id: 'g4', tr: "4'lü Ganyan", legs: 4, positions: 1, ordered: false, unitTL: 1.75, desc: '4 koşunun birincileri' },
  g5: { id: 'g5', tr: "5'li Ganyan", legs: 5, positions: 1, ordered: false, unitTL: 1.5, desc: '5 koşunun birincileri' },
  g6: { id: 'g6', tr: "6'lı Ganyan (Altılı)", legs: 6, positions: 1, ordered: false, unitTL: 1.25, desc: '6 koşunun birincileri' },
  g7: { id: 'g7', tr: "7'li Ganyan", legs: 7, positions: 1, ordered: false, unitTL: 2, desc: '7 koşunun birincileri' },
};
export const unitPriceFor = (bt: BetType, hippodromeId?: string) =>
  bt === 'g6' && ['tr_diy', 'tr_ela', 'tr_san'].includes(hippodromeId || '') ? 1 : BET_SPECS[bt].unitTL;

/** Final tier split (approved 13.10.2026, server-enforced): Standard = single-race basics + çifte; Premium = rest + target mode + calibration details. */
export const STANDARD_BETS: BetType[] = ['ganyan', 'plase', 'ikili', 'sirali_ikili', 'plase_ikili', 'uclu', 'cifte'];
export const PREMIUM_ONLY_BETS: BetType[] = ['tabela', 'sirali_besli', 'g3', 'g4', 'g5', 'g6', 'g7'];
export const PROB_LABEL_TR = 'Olasılık tahminidir, garanti değildir';
export const PROB_LABEL_EN = 'Probability estimate, not a guarantee';
/** English bet-type names (display only; ids unchanged). */
const BET_NAME_EN: Record<string, string> = { ganyan: 'Win', plase: 'Place', ikili: 'Quinella', sirali_ikili: 'Exacta', plase_ikili: 'Place Quinella', uclu: 'Trifecta', tabela: 'Superfecta (Tabela)', sirali_besli: 'Super High Five', cifte: 'Daily Double', g3: 'Pick 3', g4: 'Pick 4', g5: 'Pick 5', g6: 'Pick 6 (Altılı)', g7: 'Pick 7' };

export function createRng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const norm = (p: number[]) => { const s = p.reduce((a, b) => a + Math.max(0, b), 0); return s > 0 ? p.map((v) => Math.max(0, v) / s) : p.map(() => 1 / (p.length || 1)); };

/** Plackett–Luce full order sample (indices), sequential draw without replacement. */
export function sampleOrder(p: number[], rng: () => number, depth = p.length): number[] {
  const w = p.slice(); let tot = w.reduce((a, b) => a + b, 0); const out: number[] = [];
  for (let k = 0; k < Math.min(depth, p.length); k++) {
    let r = rng() * tot, j = 0;
    for (; j < w.length; j++) { if (w[j] <= 0) continue; r -= w[j]; if (r <= 0) break; }
    if (j >= w.length) j = w.findIndex((v) => v > 0);
    if (j < 0) break;
    out.push(j); tot -= w[j]; w[j] = 0;
  }
  return out;
}

export interface Leg { ids: string[]; probs: number[] } // runners (non-scratched) + engine win probabilities
export interface Coupon { betType: BetType; /** per position (single race) or per leg (multi-leg): selected horse ids */ sel: string[][] }

export const placeDepth = (fieldSize: number) => (fieldSize <= 7 ? 2 : 3);

function choose2(n: number) { return n < 2 ? 0 : (n * (n - 1)) / 2; }
/** Number of distinct ordered tuples with t[i] ∈ sel[i], all distinct. */
function orderedTuples(sel: string[][], i = 0, used = new Set<string>()): number {
  if (i === sel.length) return 1;
  let n = 0; for (const id of new Set(sel[i])) if (!used.has(id)) { used.add(id); n += orderedTuples(sel, i + 1, used); used.delete(id); }
  return n;
}
/** TJK combination count. */
export function combinations(c: Coupon): number {
  const spec = BET_SPECS[c.betType]; const s = c.sel.map((x) => [...new Set(x)]);
  if (spec.legs > 1) return s.length === spec.legs ? s.reduce((a, x) => a * x.length, 1) : 0;
  if (c.betType === 'ganyan' || c.betType === 'plase') return s[0]?.length || 0;
  if (c.betType === 'ikili' || c.betType === 'plase_ikili') return choose2(s[0]?.length || 0);
  return s.length === spec.positions ? orderedTuples(s) : 0;
}
export const couponCost = (c: Coupon, hippodromeId?: string) => +(combinations(c) * unitPriceFor(c.betType, hippodromeId)).toFixed(2);

/** Does a sampled finishing order (ids, best first) hit a single-race coupon? */
export function hitsSingle(bt: BetType, sel: string[][], order: string[], fieldSize: number): boolean {
  const S0 = new Set(sel[0] || []);
  switch (bt) {
    case 'ganyan': return S0.has(order[0]);
    case 'plase': return order.slice(0, placeDepth(fieldSize)).some((id) => S0.has(id));
    case 'ikili': return order.length >= 2 && S0.has(order[0]) && S0.has(order[1]);
    case 'plase_ikili': return order.slice(0, 3).filter((id) => S0.has(id)).length >= 2;
    default: { const k = BET_SPECS[bt].positions; if (order.length < k) return false; for (let i = 0; i < k; i++) if (!(sel[i] || []).includes(order[i])) return false; return true; }
  }
}

export interface ProbResult { prob: number; ciLow: number; ciHigh: number; sims: number; hits: number; method: 'monte_carlo'; analytic?: number }
/** Wilson 95% interval. */
export function wilson(h: number, n: number): [number, number] {
  if (!n) return [0, 1]; const z = 1.96, p = h / n, d = 1 + z * z / n;
  const c = (p + z * z / (2 * n)) / d, m = (z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))) / d;
  return [Math.max(0, c - m), Math.min(1, c + m)];
}

/** Monte Carlo hit probability. legs.length must equal spec.legs (single race → 1 leg). */
export function simulateCoupon(c: Coupon, legs: Leg[], sims = 20000, seed = 12345): ProbResult {
  const spec = BET_SPECS[c.betType]; const rng = createRng(seed);
  const P = legs.map((l) => norm(l.probs));
  const depth = spec.legs > 1 ? 1 : c.betType === 'plase' ? placeDepth(legs[0].ids.length) : c.betType === 'plase_ikili' ? 3 : Math.max(2, spec.positions);
  let hits = 0;
  for (let s = 0; s < sims; s++) {
    let ok = true;
    for (let L = 0; L < legs.length && ok; L++) {
      const ord = sampleOrder(P[L], rng, depth).map((i) => legs[L].ids[i]);
      ok = spec.legs > 1 ? (c.sel[L] || []).includes(ord[0]) : hitsSingle(c.betType, c.sel, ord, legs[L].ids.length);
    }
    if (ok) hits++;
  }
  const [lo, hi] = wilson(hits, sims);
  return { prob: hits / sims, ciLow: lo, ciHigh: hi, sims, hits, method: 'monte_carlo', analytic: analyticProb(c, legs) ?? undefined };
}

/** Exact Harville values where cheap (ganyan, ikili, sıralı ikili/üçlü/tabela, multi-leg ganyan); null otherwise. */
export function analyticProb(c: Coupon, legs: Leg[]): number | null {
  const spec = BET_SPECS[c.betType];
  const pm = (L: Leg) => { const p = norm(L.probs); return new Map(L.ids.map((id, i) => [id, p[i]])); };
  if (spec.legs > 1) return legs.reduce((a, L, i) => { const m = pm(L); return a * [...new Set(c.sel[i] || [])].reduce((s, id) => s + (m.get(id) || 0), 0); }, 1);
  const m = pm(legs[0]);
  const ordered = (ids: string[]) => { let pr = 1, used = 0; for (const id of ids) { const p = m.get(id) || 0; if (p <= 0 || 1 - used <= 1e-12) return 0; pr *= p / (1 - used); used += p; } return pr; };
  if (c.betType === 'ganyan') return [...new Set(c.sel[0] || [])].reduce((s, id) => s + (m.get(id) || 0), 0);
  if (c.betType === 'ikili') { const S = [...new Set(c.sel[0] || [])]; let t = 0; for (const a of S) for (const b of S) if (a !== b) t += ordered([a, b]); return t; }
  if (spec.ordered) { let t = 0; const rec = (i: number, acc: string[]) => { if (i === spec.positions) { t += ordered(acc); return; } for (const id of new Set(c.sel[i] || [])) if (!acc.includes(id)) rec(i + 1, [...acc, id]); }; rec(0, []); return t; }
  return null;
}

/**
 * Target mode: cheapest coupon reaching `target` (greedy by marginal probability per TL).
 * Uses a fixed set of pre-sampled orders (common random numbers) so steps are comparable; final value re-simulated.
 */
export function optimizeForTarget(betType: BetType, legs: Leg[], target: number, opts: { sims?: number; maxCostTL?: number; hippodromeId?: string; seed?: number } = {}) {
  const spec = BET_SPECS[betType]; const sims = opts.sims ?? 6000; const maxCost = opts.maxCostTL ?? 20000;
  const rng = createRng(opts.seed ?? 777);
  const P = legs.map((l) => norm(l.probs));
  const depth = spec.legs > 1 ? 1 : betType === 'plase' ? placeDepth(legs[0].ids.length) : betType === 'plase_ikili' ? 3 : Math.max(2, spec.positions);
  const samples: string[][][] = Array.from({ length: sims }, () => legs.map((L, i) => sampleOrder(P[i], rng, depth).map((k) => L.ids[k])));
  const slots = spec.legs > 1 ? spec.legs : spec.positions;
  const ranked = legs.map((L, i) => L.ids.map((id, k) => [id, P[i][k]] as const).sort((a, b) => b[1] - a[1]).map((x) => x[0]));
  const rk = (slot: number) => ranked[spec.legs > 1 ? slot : 0];
  const est = (sel: string[][]) => { let h = 0; for (const s of samples) { let ok = true; for (let L = 0; L < legs.length && ok; L++) ok = spec.legs > 1 ? sel[L].includes(s[L][0]) : hitsSingle(betType, sel, s[L], legs[L].ids.length); if (ok) h++; } return h / sims; };
  // start: minimal valid coupon from the top-ranked horses
  let sel: string[][] = Array.from({ length: slots }, (_, i) => [rk(i)[spec.legs > 1 ? 0 : i]].filter(Boolean) as string[]);
  if (betType === 'ikili' || betType === 'plase_ikili') sel = [ranked[0].slice(0, 2)];
  let p = est(sel); const cost = (s: string[][]) => couponCost({ betType, sel: s }, opts.hippodromeId);
  let guard = 0;
  while (p < target && guard++ < 200) {
    let best: { s: string[][]; p: number; v: number } | null = null; const c0 = cost(sel);
    for (let i = 0; i < slots; i++) {
      const cand = rk(i).find((id) => !sel[i].includes(id)); if (!cand) continue;
      const s = sel.map((x, j) => (j === i ? [...x, cand] : x)); const c1 = cost(s); if (c1 > maxCost) continue;
      const p1 = est(s); const v = (p1 - p) / Math.max(1e-9, c1 - c0);
      if (!best || v > best.v) best = { s, p: p1, v };
    }
    if (!best) break; sel = best.s; p = best.p;
  }
  const final = simulateCoupon({ betType, sel }, legs, 20000, 4242);
  return { betType, sel, combinations: combinations({ betType, sel }), unitTL: unitPriceFor(betType, opts.hippodromeId), costTL: cost(sel), target, reached: final.prob >= target, ...final };
}

/** Selections built from a (virtual) finishing order for a single-race bet type. */
export function couponFromOrder(bt: BetType, order: string[]): string[][] | null {
  const o = order;
  switch (bt) {
    case 'ganyan': case 'plase': return o[0] ? [[o[0]]] : null;
    case 'ikili': case 'plase_ikili': return o.length >= 2 ? [[o[0], o[1]]] : null;
    case 'sirali_ikili': return o.length >= 2 ? [[o[0]], [o[1]]] : null;
    case 'uclu': return o.length >= 3 ? [[o[0]], [o[1]], [o[2]]] : null;
    case 'tabela': return o.length >= 4 ? [[o[0]], [o[1]], [o[2]], [o[3]]] : null;
    case 'sirali_besli': return o.length >= 5 ? o.slice(0, 5).map((x) => [x]) : null;
    default: return null;
  }
}
export const SINGLE_RACE_BETS: BetType[] = ['ganyan', 'plase', 'ikili', 'sirali_ikili', 'plase_ikili', 'uclu', 'tabela', 'sirali_besli'];

/** Full AI auto-pick button labels (kept as literals so the live JS bundle can be verified). */
export const AI_PICK_LABEL: Record<BetType, { tr: string; en: string; es: string }> = {
  ganyan: { tr: 'Yapay zeka ganyan', en: 'AI win', es: 'IA ganador' },
  plase: { tr: 'Yapay zeka plase', en: 'AI place', es: 'IA place' },
  ikili: { tr: 'Yapay zeka ikili', en: 'AI quinella', es: 'IA quiniela' },
  sirali_ikili: { tr: 'Yapay zeka sıralı ikili', en: 'AI exacta', es: 'IA exacta' },
  plase_ikili: { tr: 'Yapay zeka plase ikili', en: 'AI show quinella', es: 'IA quiniela place' },
  uclu: { tr: 'Yapay zeka sıralı üçlü', en: 'AI trifecta', es: 'IA trifecta' },
  tabela: { tr: 'Yapay zeka tabela', en: 'AI superfecta', es: 'IA superfecta' },
  sirali_besli: { tr: 'Yapay zeka sıralı beşli', en: 'AI super high five', es: 'IA cinco ordenado' },
  cifte: { tr: 'Yapay zeka çifte', en: 'AI daily double', es: 'IA doblete' },
  g3: { tr: "Yapay zeka 3'lü ganyan", en: 'AI pick 3', es: 'IA pick 3' },
  g4: { tr: "Yapay zeka 4'lü ganyan", en: 'AI pick 4', es: 'IA pick 4' },
  g5: { tr: "Yapay zeka 5'li ganyan", en: 'AI pick 5', es: 'IA pick 5' },
  g6: { tr: "Yapay zeka 6'lı ganyan", en: 'AI pick 6', es: 'IA pick 6' },
  g7: { tr: "Yapay zeka 7'li ganyan", en: 'AI pick 7', es: 'IA pick 7' },
};
export function aiPickLabel(bt: BetType, lang: string = 'tr'): string {
  const row = AI_PICK_LABEL[bt];
  if (!row) return lang === 'en' ? `AI ${bt}` : lang === 'es' ? `IA ${bt}` : `Yapay zeka ${bt}`;
  return (row as any)[lang] || row.tr;
}

/**
 * Auto-pick a 1-combination coupon from horses ranked by the AI win-probability engine
 * (best first) in each consecutive race. Null if the field or available legs are too short.
 * Single-race types reuse couponFromOrder (ganyan/plase: favorite; ikili/plase ikili: top 2
 * unordered; ordered types: top N in rank order). Multi-leg (çifte, 3–7'li ganyan): the
 * favorite of each leg.
 */
export function autoPickCoupon(bt: BetType, rankedIdsPerLeg: string[][]): string[][] | null {
  const spec = BET_SPECS[bt];
  if (!spec) return null;
  const legs = (rankedIdsPerLeg || []).map((ids) => [...new Set((ids || []).filter(Boolean))]);
  if (spec.legs > 1) {
    if (legs.length < spec.legs) return null;
    const sel = legs.slice(0, spec.legs).map((ids) => (ids[0] ? [ids[0]] : []));
    return sel.every((s) => s.length) ? sel : null;
  }
  return couponFromOrder(bt, legs[0] || []);
}

/**
 * Most frequent single-combination coupons across `sims` virtual races (Plackett–Luce): top-k per bet type.
 * prob = share of virtual races in which that 1-combination coupon hits.
 */
export function topVirtualCoupons(leg: Leg, bt: BetType, k = 5, sims = 20000, seed = 31337) {
  const rng = createRng(seed); const P = norm(leg.probs); const n = leg.ids.length;
  const depth = bt === 'plase' ? placeDepth(n) : bt === 'plase_ikili' ? 3 : Math.max(2, BET_SPECS[bt].positions);
  const cnt = new Map<string, number>();
  const inc = (key: string) => cnt.set(key, (cnt.get(key) || 0) + 1);
  for (let s = 0; s < sims; s++) {
    const o = sampleOrder(P, rng, depth).map((i) => leg.ids[i]);
    if (bt === 'ganyan') inc(o[0]);
    else if (bt === 'plase') o.slice(0, depth).forEach(inc);
    else if (bt === 'ikili') inc([o[0], o[1]].sort().join('|'));
    else if (bt === 'plase_ikili') { const t = o.slice(0, 3); for (let i = 0; i < t.length; i++) for (let j = i + 1; j < t.length; j++) inc([t[i], t[j]].sort().join('|')); }
    else inc(o.slice(0, BET_SPECS[bt].positions).join('>'));
  }
  return [...cnt.entries()].sort((a, b) => b[1] - a[1]).slice(0, k).map(([key, c]) => {
    const ids = key.split(/[|>]/); const sel = key.includes('>') ? ids.map((x) => [x]) : [ids];
    const [lo, hi] = wilson(c, sims);
    return { betType: bt, sel, prob: c / sims, ciLow: lo, ciHigh: hi, sims, combinations: 1, costTL: unitPriceFor(bt) };
  });
}

/** Alternative bet types (single race) allowed for a tier, excluding the current one. */
export function altBetCandidates(current: string, premium: boolean): BetType[] {
  const rel = RELATED_BETS[current as BetType];
  return SINGLE_RACE_BETS.filter((b) => b !== current && (!rel || rel.includes(b)) && (premium || STANDARD_BETS.includes(b)));
}
/**
 * Recommendation rule (documented, used by the collider/transfer suggestion and "Analiz bilgisi"):
 * - Only RELATED bet types are compared (one step easier/harder on the same finishing order, e.g.
 *   Ganyan ↔ Plase/İkili, Sıralı Üçlü ↔ Sıralı İkili/Tabela). Never Ganyan → Sıralı Beşli.
 * - A suggestion must reach at least MIN_ALT_HIT (5%) hit probability.
 * - "Genuinely better" = higher hit probability: at least ALT_MIN_REL_GAIN (10%) relatively AND
 *   ALT_MIN_ABS_GAIN (1 point) absolutely above the current coupon.
 * - Trade-off (recommendBetType only): a lower hit rate is accepted only when the expected
 *   profit is positive and at least ALT_MIN_EV_GAIN (0.2 units) better than the current coupon,
 *   and the hit rate stays ≥ max(MIN_ALT_HIT, half of the current one).
 * Otherwise there is no recommendation.
 */
export const RELATED_BETS: Partial<Record<BetType, BetType[]>> = {
  ganyan: ['plase', 'ikili'],
  plase: ['ganyan', 'plase_ikili'],
  ikili: ['ganyan', 'plase_ikili', 'sirali_ikili'],
  plase_ikili: ['plase', 'ikili'],
  sirali_ikili: ['ikili', 'uclu'],
  uclu: ['sirali_ikili', 'tabela'],
  tabela: ['uclu', 'sirali_besli'],
  sirali_besli: ['tabela'],
};
export const MIN_ALT_HIT = 0.05;
export const ALT_MIN_REL_GAIN = 0.10;
export const ALT_MIN_ABS_GAIN = 0.01;
export const ALT_MIN_EV_GAIN = 0.2;
export const isRelatedBet = (current: string, b: string) => !!RELATED_BETS[current as BetType]?.includes(b as BetType);
const clearlyHigher = (p: number, cur: number | null | undefined) => cur == null || (p >= cur * (1 + ALT_MIN_REL_GAIN) && p - cur >= ALT_MIN_ABS_GAIN);
/** Highest-probability alternative that is clearly better than the current coupon (see rule above); null otherwise. */
export function pickBestAlternative<T extends { prob: number; b?: string }>(currentProb: number | null | undefined, alts: (T | null | undefined)[], current?: string): T | null {
  let best: T | null = null;
  for (const a of alts) {
    if (!a || typeof a.prob !== 'number' || !Number.isFinite(a.prob) || a.prob < MIN_ALT_HIT) continue;
    if (current && a.b && (a.b === current || !isRelatedBet(current, a.b))) continue;
    if (!best || a.prob > best.prob) best = a;
  }
  return best && clearlyHigher(best.prob, currentProb) ? best : null;
}
export interface BetRow { betType: string; hitProb: number | null; ev: number | null }
/** "Önerilen bahis türü" for the current coupon: higher hit first (best EV among those), else the EV trade-off; null = no recommendation. */
export function recommendBetType<T extends BetRow>(current: string | undefined, currentHit: number | null | undefined, currentEv: number | null | undefined, rows: T[]): T | null {
  if (!current || currentHit == null || !Number.isFinite(currentHit)) return null;
  const cands = rows.filter((r) => r.betType !== current && isRelatedBet(current, r.betType) && r.hitProb != null && r.hitProb >= MIN_ALT_HIT);
  const higher = cands.filter((r) => clearlyHigher(r.hitProb!, currentHit));
  if (higher.length) return higher.sort((a, b) => (b.ev ?? -Infinity) - (a.ev ?? -Infinity) || b.hitProb! - a.hitProb!)[0];
  const trade = cands.filter((r) => r.ev != null && r.ev > 0 && r.ev >= (currentEv ?? 0) + ALT_MIN_EV_GAIN && r.hitProb! >= Math.max(MIN_ALT_HIT, currentHit / 2));
  return trade.length ? trade.sort((a, b) => b.ev! - a.ev!)[0] : null;
}
export const LOW_PROB_NOTE_TR = 'En olası sıralama bile tam bu sırayla gelme ihtimali düşüktür; her at ihtimali çarpar.';

/** Per-race availability. Our ingested program has no per-race bet list, so this applies TJK rules
 * (Bahisler page): a single-race type needs at least as many runners as the positions it predicts
 * (Plase İkili needs ≥3, Tabela ≥4); a multi-leg type needs that many consecutive races at the same
 * hippodrome after (and including) the chosen one. */
export function betUnavailableReason(bt: BetType, fieldSize: number, legsAvailable: number, lang: string = 'tr'): string | null {
  const en = lang !== 'tr';
  const s = BET_SPECS[bt]; if (!s) return en ? 'Unknown bet type' : 'Bilinmeyen bahis türü';
  if (s.legs > 1) return legsAvailable >= s.legs ? null : en ? `${s.legs} consecutive races are needed from the selected race (${legsAvailable} available)` : `Seçili koşudan itibaren ${s.legs} ardışık koşu gerekir (${legsAvailable} var)`;
  if (fieldSize <= 0) return en ? 'Select a race first' : 'Önce bir koşu seçin';
  const need = bt === 'plase_ikili' ? 3 : bt === 'ikili' ? 2 : bt === 'plase' ? 2 : Math.max(1, s.positions);
  return fieldSize >= need ? null : en ? `At least ${need} horses are needed in this race (${fieldSize} runners)` : `Bu koşuda en az ${need} at gerekir (${fieldSize} at var)`;
}
export function betAvailable(bt: BetType, fieldSize: number, legsAvailable: number): boolean { return betUnavailableReason(bt, fieldSize, legsAvailable) === null; }
export const betAllowedForTier = (bt: BetType, premium: boolean) => premium || STANDARD_BETS.includes(bt);
/** Suggestion text (no guarantee language). */
const pctTr = (p: number) => (p * 100).toLocaleString('tr-TR', { maximumFractionDigits: 1 });
const pctEn = (p: number) => (p * 100).toLocaleString('en-US', { maximumFractionDigits: 1 });
export const altSuggestionText = (bt: BetType, prob: number, currentProb?: number | null, lang: string = 'tr') => {
  const cur = currentProb != null && Number.isFinite(currentProb);
  if (lang !== 'tr') return `If you play ${BET_NAME_EN[bt] || BET_SPECS[bt].tr}, the hit probability could be ${pctEn(prob)}%${cur ? ` (current coupon ${pctEn(currentProb as number)}%)` : ''}`;
  return `${BET_SPECS[bt].tr} oynarsanız isabet olasılığı %${pctTr(prob)} olabilir${cur ? ` (şu anki kupon %${pctTr(currentProb as number)})` : ''}`;
};
/**
 * Why the "Yapay zeka …" auto-pick cannot fill this bet type right now (null = it can).
 * Same rules as the bet-type buttons (consecutive races / field size), plus the AI ranking itself.
 * The UI disables the AI button and shows this text instead of silently doing nothing.
 */
export function aiPickUnavailableReason(bt: BetType, rankedIdsPerLeg: string[][], fieldSize: number, legsAvailable: number, lang: string = 'tr'): string | null {
  const en = lang !== 'tr';
  const spec = BET_SPECS[bt]; if (!spec) return en ? 'Unknown bet type' : 'Bilinmeyen bahis türü';
  const base = betUnavailableReason(bt, fieldSize, legsAvailable, lang);
  if (base) return spec.legs > 1 ? (en ? `${base}. Pick an earlier race.` : `${base}. Daha erken bir koşu seçin.`) : base;
  return autoPickCoupon(bt, rankedIdsPerLeg) ? null : en ? 'Not enough horse data for the AI ranking.' : 'Yapay zeka sıralaması için yeterli at verisi yok.';
}
/** Bet types that can be played in the selected race (enough runners / consecutive races), in TJK order. */
export function availableBetTypes(fieldSize: number, legsAvailable: number): BetType[] {
  return (Object.keys(BET_SPECS) as BetType[]).filter((b) => betAvailable(b, fieldSize, legsAvailable));
}
/**
 * Coupon to show at once when the user switches bet type in the simulator: a collider order (after a
 * "Kupona aktar") wins for single-race types, otherwise the AI ranking. Null when it cannot be filled.
 */
export function fillForBetType(bt: BetType, rankedIdsPerLeg: string[][], colliderOrder?: string[] | null): string[][] | null {
  const spec = BET_SPECS[bt]; if (!spec) return null;
  if (spec.legs === 1 && colliderOrder && colliderOrder.length) { const s = couponFromOrder(bt, colliderOrder); if (s) return s; }
  return autoPickCoupon(bt, rankedIdsPerLeg);
}
