// 'Analiz modu' (Basit / Dengeli / Derin araştırma) + optional 'Motor' override. Server is the source of truth.
export type AnalysisMode = 'basit' | 'dengeli' | 'derin';
export type MotorId = 'harville' | 'agf' | 'form' | 'karma';
export interface ModeSpec { id: AnalysisMode; tr: string; desc: string; engine: MotorId; sims: number; showRest: boolean; showCommentary: boolean }
export const MODES: Record<AnalysisMode, ModeSpec> = {
  basit: { id: 'basit', tr: 'Basit', desc: 'İstatistiksel motor (Harville), 5.000 simülasyon.', engine: 'harville', sims: 5000, showRest: false, showCommentary: false },
  dengeli: { id: 'dengeli', tr: 'Dengeli', desc: 'Karma: İstatistik + AGF + Form ortalaması, 20.000 simülasyon.', engine: 'karma', sims: 20000, showRest: false, showCommentary: false },
  derin: { id: 'derin', tr: 'Derin araştırma', desc: 'Karma motor + dinlenme/yük bilgisi (yalnız bilgi amaçlı) + 50.000 simülasyon + yapay zekâ yorumu.', engine: 'karma', sims: 50000, showRest: true, showCommentary: true },
};
export const MOTORS: Record<MotorId, { tr: string }> = { harville: { tr: 'İstatistik' }, agf: { tr: 'AGF' }, form: { tr: 'Form' }, karma: { tr: 'Karma' } };
/** Free/Standard: Basit only (the long-standing default prediction). */
export const FIXED_MODE: AnalysisMode = 'basit';

export interface ResolvedMode extends ModeSpec { mode: AnalysisMode; motor: MotorId; motorOverridden: boolean; locked: boolean; denied: boolean }
export function resolveMode(premium: boolean, mode?: unknown, motor?: unknown): ResolvedMode {
  const m: AnalysisMode = premium && typeof mode === 'string' && mode in MODES ? (mode as AnalysisMode) : premium ? 'dengeli' : FIXED_MODE;
  const spec = MODES[m];
  const over = premium && typeof motor === 'string' && motor in MOTORS ? (motor as MotorId) : null;
  const denied = !premium && ((typeof mode === 'string' && mode !== '' && mode !== FIXED_MODE) || (typeof motor === 'string' && motor !== '' && motor !== spec.engine));
  return { ...spec, mode: m, motor: over ?? spec.engine, motorOverridden: !!over && over !== spec.engine, locked: !premium, denied };
}
/** Karma = arithmetic mean of the available engine probabilities (renormalised). */
export function blendProbs(...lists: number[][]): number[] {
  const n = lists[0]?.length || 0; const out = new Array(n).fill(0);
  for (const l of lists) for (let i = 0; i < n; i++) out[i] += (l[i] || 0) / lists.length;
  const s = out.reduce((a, b) => a + b, 0) || 1; return out.map((v) => v / s);
}
