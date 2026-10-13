/**
 * Premium analytics — pure functions on top of the deterministic engine (scoreField).
 * Everything here is derived from engine win probabilities; no invented numbers.
 */
import { scoreField, type SimHorseInput, type SimContext, type HorseSimScore } from './simulationEngine';

export interface HorseInsight {
  rank: number;
  horseId: string;
  horseName: string;
  programNo?: number;
  gateNumber?: number;
  /** 0–1 */
  winProb: number;
  /** 0–1, P(finish 1st–3rd), Harville model from winProb */
  top3Prob: number;
  scratched?: boolean;
}

/**
 * Harville top-3: P(i in top3) = P1(i) + P2(i) + P3(i), where
 * P2(i) = Σ_j p_j · p_i/(1−p_j), P3(i) = Σ_{j≠k} p_j · p_k/(1−p_j) · p_i/(1−p_j−p_k).
 * Known bias: Harville over-states favourites' place chances slightly.
 */
export function harvilleTop3(probs: number[]): number[] {
  const n = probs.length;
  const out = new Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    const pi = probs[i];
    if (!(pi > 0)) continue;
    let p2 = 0, p3 = 0;
    for (let j = 0; j < n; j++) {
      if (j === i || !(probs[j] > 0)) continue;
      const rj = 1 - probs[j];
      if (rj <= 1e-12) continue;
      p2 += probs[j] * (pi / rj);
      for (let k = 0; k < n; k++) {
        if (k === i || k === j || !(probs[k] > 0)) continue;
        const rjk = 1 - probs[j] - probs[k];
        if (rjk <= 1e-12) continue;
        p3 += probs[j] * (probs[k] / rj) * (pi / rjk);
      }
    }
    out[i] = Math.min(1, pi + p2 + p3);
  }
  return out;
}

export function raceInsights(
  horses: (SimHorseInput & { programNo?: number; gateNumber?: number })[],
  ctx: SimContext = {},
): HorseInsight[] {
  const scores: HorseSimScore[] = scoreField(horses, ctx);
  const byId = new Map(scores.map((s) => [s.horseId, s]));
  const rows = horses.map((h) => {
    const s = byId.get(h.id)!;
    return { h, s, p: s.scratched ? 0 : s.winProb };
  });
  const top3 = harvilleTop3(rows.map((r) => r.p));
  return rows
    .map((r, i) => ({
      rank: 0,
      horseId: r.h.id,
      horseName: r.h.name,
      programNo: r.h.programNo,
      gateNumber: r.h.gateNumber,
      winProb: r.p,
      top3Prob: top3[i],
      scratched: r.s.scratched || undefined,
    }))
    .sort((a, b) => (a.scratched === b.scratched ? b.winProb - a.winProb : a.scratched ? 1 : -1))
    .map((r, i) => ({ ...r, rank: i + 1 }));
}

// ---------------- Altılı ganyan coupon optimizer ----------------

/** TJK 6'lı ganyan unit price (TL), TJK Bahisler page (5 Jan 2026 tariff). */
export const ALTILI_UNIT_TL_DEFAULT = 1.25;
export const ALTILI_UNIT_TL_LOW = 1.0; // Diyarbakır, Elazığ, Şanlıurfa, abroad
export const MIN_TICKET_TL = 20; // asgari iştirak bedeli (all pool bets)
export const MAX_TICKET_TL = 12000; // azami iştirak bedeli

export function altiliUnitPrice(hippodromeId?: string): number {
  return ['tr_diy', 'tr_ela', 'tr_san'].includes(hippodromeId || '') ? ALTILI_UNIT_TL_LOW : ALTILI_UNIT_TL_DEFAULT;
}

export interface OptimizerLeg {
  raceId: string;
  /** candidates with win probability (0–1); scratched excluded by caller */
  horses: { horseId: string; horseName: string; programNo?: number; winProb: number }[];
}

export interface OptimizedCoupon {
  legs: { raceId: string; picks: { horseId: string; horseName: string; programNo?: number; winProb: number }[]; legProb: number }[];
  combinations: number;
  unitPrice: number;
  /** combinations × unitPrice (misli 1) */
  baseCost: number;
  /** misli needed to reach MIN_TICKET_TL */
  misli: number;
  /** what you'd actually pay = baseCost × misli */
  ticketCost: number;
  /** product of leg probabilities (independence assumption), 0–1 */
  hitProb: number;
  budget: number;
  feasible: boolean;
}

/**
 * Most probable altılı within budget.
 * Objective: maximize Π_legs Σ_{picked} p  subject to paid cost ≤ budget, where
 * paid = Π n_leg × unit × misli and misli = max(1, ceil(20 TL / (Π n_leg × unit))).
 * Each leg starts with its favourite; then greedily adds the horse with the best
 * Δlog(prob) / Δlog(cost) ratio while it fits. Leg results assumed independent.
 * Exhaustive check for small budgets is done in tests to validate greedy.
 */
export function optimizeAltili(legsIn: OptimizerLeg[], budget: number, unitPrice = ALTILI_UNIT_TL_DEFAULT): OptimizedCoupon {
  const legs = legsIn.map((l) => ({ raceId: l.raceId, sorted: [...l.horses].filter((h) => h.winProb > 0).sort((a, b) => b.winProb - a.winProb) }));
  const n = legs.map(() => 1);
  const sumP = legs.map((l) => l.sorted[0]?.winProb ?? 0);
  const cost = () => n.reduce((a, b) => a * b, 1) * unitPrice;
  /** what is actually paid: misli raised so the ticket reaches the 20 TL minimum */
  const effCost = (base: number) => base * Math.max(1, Math.ceil(MIN_TICKET_TL / base - 1e-9));
  const cap = Math.min(budget, MAX_TICKET_TL);
  const feasible = legs.every((l) => l.sorted.length > 0) && effCost(cost()) <= cap + 1e-9;
  if (feasible) {
    for (;;) {
      let best = -1, bestRatio = 0;
      for (let i = 0; i < legs.length; i++) {
        const next = legs[i].sorted[n[i]];
        if (!next) continue;
        const newCost = (cost() / n[i]) * (n[i] + 1);
        if (effCost(newCost) > cap + 1e-9) continue;
        const ratio = Math.log((sumP[i] + next.winProb) / sumP[i]) / Math.log((n[i] + 1) / n[i]);
        if (ratio > bestRatio) { bestRatio = ratio; best = i; }
      }
      if (best < 0) break;
      sumP[best] += legs[best].sorted[n[best]].winProb;
      n[best]++;
    }
  }
  const combinations = n.reduce((a, b) => a * b, 1);
  const baseCost = +(combinations * unitPrice).toFixed(2);
  const misli = Math.max(1, Math.ceil(MIN_TICKET_TL / baseCost - 1e-9));
  return {
    legs: legs.map((l, i) => ({ raceId: l.raceId, picks: l.sorted.slice(0, n[i]), legProb: Math.min(1, sumP[i]) })),
    combinations,
    unitPrice,
    baseCost,
    misli,
    ticketCost: +(baseCost * misli).toFixed(2),
    hitProb: feasible ? sumP.reduce((a, b) => a * Math.min(1, b), 1) : 0,
    budget,
    feasible,
  };
}
