// Hard monthly spend limiter for Gemini commentary. State persisted as JSON (volume). Pure core + tiny fs wrapper.
import fs from 'fs';
import path from 'path';
export const LLM_MODEL = 'gemini-3.5-flash-lite';
/** Paid-tier Standard list price, USD per 1M tokens. Source: https://ai.google.dev/gemini-api/docs/pricing (gemini-3.5-flash-lite, Standard paid tier, text input; output incl. thinking; page 'Last updated 2026-10-13 UTC'). */
export const PRICE_PER_M = { input: 0.30, output: 2.50 };
export const MONTHLY_LIMIT_USD = 5;
export const DAILY_CALL_CAP = 60;
/** Worst-case cost reserved before a call (4k in + 2k out incl. thinking, ~2x the expected prompt/400-token output) so a call can never push spend over the limit. */
export const MAX_CALL_COST_USD = (4000 * PRICE_PER_M.input + 2000 * PRICE_PER_M.output) / 1e6;
export interface BudgetState { month: string; spentUsd: number; calls: number; day: string; callsToday: number; inputTokens: number; outputTokens: number }
const trDay = (now: Date) => new Date(now.getTime() + 3 * 3600e3).toISOString().slice(0, 10);
export function rollover(s: BudgetState | null, now: Date): BudgetState {
  const day = trDay(now), month = day.slice(0, 7);
  let st: BudgetState = s && s.month === month ? { ...s } : { month, spentUsd: 0, calls: 0, day, callsToday: 0, inputTokens: 0, outputTokens: 0 };
  if (st.day !== day) st = { ...st, day, callsToday: 0 };
  return st;
}
export type Gate = { ok: true } | { ok: false; reason: 'monthly_limit' | 'daily_cap' | 'no_key' };
export function canCall(s: BudgetState, opts: { limitUsd?: number; dailyCap?: number } = {}): Gate {
  const limit = opts.limitUsd ?? MONTHLY_LIMIT_USD, cap = opts.dailyCap ?? DAILY_CALL_CAP;
  if (s.spentUsd + MAX_CALL_COST_USD > limit) return { ok: false, reason: 'monthly_limit' };
  if (s.callsToday >= cap) return { ok: false, reason: 'daily_cap' };
  return { ok: true };
}
export function costOf(u: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number } | undefined): { inT: number; outT: number; usd: number } {
  const inT = u?.promptTokenCount ?? 0, outT = (u?.candidatesTokenCount ?? 0) + (u?.thoughtsTokenCount ?? 0);
  // Missing usage metadata => charge worst case (never under-count).
  const usd = u ? (inT * PRICE_PER_M.input + outT * PRICE_PER_M.output) / 1e6 : MAX_CALL_COST_USD;
  return { inT, outT, usd };
}
export function record(s: BudgetState, u: Parameters<typeof costOf>[0]): BudgetState {
  const c = costOf(u);
  return { ...s, spentUsd: +(s.spentUsd + c.usd).toFixed(8), calls: s.calls + 1, callsToday: s.callsToday + 1, inputTokens: s.inputTokens + c.inT, outputTokens: s.outputTokens + c.outT };
}
export class BudgetStore {
  constructor(private file: string) {}
  load(now = new Date()): BudgetState {
    let s: BudgetState | null = null;
    try { s = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch {}
    return rollover(s, now);
  }
  save(s: BudgetState) { fs.mkdirSync(path.dirname(this.file), { recursive: true }); const t = this.file + '.tmp'; fs.writeFileSync(t, JSON.stringify(s)); fs.renameSync(t, this.file); }
}
export const COMMENTARY_LABEL_TR = 'Yapay zekâ yorumu, tahmin garantisi değildir';
export const COMMENTARY_UNAVAILABLE_TR = 'Yorum bu ay için kullanılamıyor';
const BANNED = /(garanti|kesin(?:likle)? kazan|banko|kesin sonuç|%\s?\d+\s*isabet|kazandırır|para kazan)/i;
export function sanitizeCommentary(t: string): string | null {
  const s = String(t || '').trim().slice(0, 1200);
  if (!s || BANNED.test(s.replace(/tahmin garantisi değildir/gi, ''))) return null;
  return s;
}
export function commentaryPrompt(race: any, horses: { name: string; jockey?: string; weight?: number; agf?: number; lastSix?: string; rest?: string }[]): string {
  return `Bir at yarışı programını tarafsız bir dille özetleyen bir yorumcusun. Türkçe, en fazla 120 kelime yaz.
KURALLAR: Kazanma vaadi, garanti, "banko", "kesin", yüzde isabet veya doğruluk iddiası, bahis tavsiyesi YASAK. Kimin kazanacağını söyleme.
Yalnızca verilen veriye dayan (AGF piyasa yüzdesi, son 6 derece, kilo, dinlenme); veri yoksa uydurma. Belirsizliği vurgula.
Koşu: ${race.name || ''} | ${race.distance || '?'}m ${race.trackType || ''}
Atlar:
${horses.map((h) => `- ${h.name} | jokey ${h.jockey || '?'} | ${h.weight ?? '?'}kg | AGF %${h.agf ?? '?'} | son6 ${h.lastSix || '-'} | ${h.rest || ''}`).join('\n')}`;
}
