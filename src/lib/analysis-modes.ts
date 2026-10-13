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

export type ModeLevel = 'free' | 'standard' | 'premium';
export const MODE_MIN: Record<AnalysisMode, ModeLevel> = { basit: 'free', dengeli: 'standard', derin: 'premium' };
const RANK: Record<ModeLevel, number> = { free: 0, standard: 1, premium: 2 };
export const modeAllowed = (level: ModeLevel, m: AnalysisMode) => RANK[level] >= RANK[MODE_MIN[m]];
export const defaultMode = (level: ModeLevel): AnalysisMode => (level === 'free' ? 'basit' : 'dengeli');
export interface ResolvedMode extends ModeSpec { mode: AnalysisMode; motor: MotorId; motorOverridden: boolean; locked: boolean; denied: boolean }
/** level: free (incl. guest) → Basit; standard → Basit+Dengeli; premium/admin → all + Motor override. */
export function resolveMode(level: ModeLevel | boolean, mode?: unknown, motor?: unknown): ResolvedMode {
  const lv: ModeLevel = level === true ? 'premium' : level === false ? 'free' : level;
  const req = typeof mode === 'string' && mode in MODES ? (mode as AnalysisMode) : null;
  let denied = !!req && !modeAllowed(lv, req);
  const m: AnalysisMode = req && !denied ? req : defaultMode(lv);
  const spec = MODES[m];
  const reqMotor = typeof motor === 'string' && motor in MOTORS ? (motor as MotorId) : null;
  if (reqMotor && lv !== 'premium' && reqMotor !== spec.engine) denied = true;
  const over = lv === 'premium' ? reqMotor : null;
  return { ...spec, mode: m, motor: over ?? spec.engine, motorOverridden: !!over && over !== spec.engine, locked: lv !== 'premium', denied };
}
/** Karma = arithmetic mean of the available engine probabilities (renormalised). */
export function blendProbs(...lists: number[][]): number[] {
  const n = lists[0]?.length || 0; const out = new Array(n).fill(0);
  for (const l of lists) for (let i = 0; i < n; i++) out[i] += (l[i] || 0) / lists.length;
  const s = out.reduce((a, b) => a + b, 0) || 1; return out.map((v) => v / s);
}
