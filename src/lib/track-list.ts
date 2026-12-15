/**
 * Location list = exactly the hippodromes that have races in the (country/tier-filtered) program.
 * Fixes the old inconsistency: /api/data/tracks returned ALL static TR hippodromes + raw extras, while
 * races came from the filtered program → empty hippodromes / missing foreign ones. Demo (no program) → static list.
 */
export interface TrackRow { id: string; name: string; country: string; city?: string; foreign?: boolean; [k: string]: any }
export function tracksFromProgram(program: any, staticList: any[], races?: any[]): TrackRow[] {
  if (!Array.isArray(program) || !program.length) {
    const ids = new Set((races || []).map((r: any) => r.hippodromeId));
    return staticList.filter((h) => !races?.length || ids.has(h.id)).map((h) => ({ ...h, country: h.country === 'Türkiye' ? 'Türkiye' : h.country }));
  }
  const byId = new Map(staticList.map((h: any) => [h.id, h]));
  const seen = new Set<string>(); const out: TrackRow[] = [];
  for (const t of program) {
    const id = t.hippodromeId; if (!id || seen.has(id)) continue; seen.add(id);
    const cc = String(t.country || 'XX').toUpperCase(); const st = byId.get(id);
    out.push(st && cc === 'TR' ? { ...st, country: 'Türkiye', countryCode: 'TR' } : { id, name: String(t.name || '').replace(/\s*\(.*\)\s*$/, '').trim(), city: t.name, country: cc === 'TR' ? 'Türkiye' : cc, countryCode: cc, foreign: cc !== 'TR' });
  }
  return out;
}
/** Picker filter shared by the hippodrome grid (country flow key: 'Türkiye' | 'GB' | 'US'). */
export function tracksForCountry(tracks: any[], flow: string): any[] {
  const f = flow.toLowerCase();
  return tracks.filter((t) => { const c = String(t.countryCode || t.country || '').toLowerCase(); const n = String(t.country || '').toLowerCase();
    return f === 'türkiye' ? c === 'tr' || n === 'türkiye' : c === f || n === f; });
}
export const isForeignRace = (r: { country?: string } | null | undefined) => !!r?.country && r.country.toUpperCase() !== 'TR';
export const FOREIGN_NOTE_TR = 'Yurt dışı · sınırlı veri';
export const FOREIGN_NO_PICK_TR = 'Bu koşuda oynamayı önermiyoruz — yurt dışı için yeterli backtest yok';
