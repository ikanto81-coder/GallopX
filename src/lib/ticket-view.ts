import { BET_SPECS } from './coupon-prob';
import { fmtPct } from './locale-case';
import { betName } from '../i18n/values';
import { horseNameGroupsFromTicket, legacyLegObjects, type SavedTicket } from './saved-ticket';

/** What the "TJK SİMÜLASYON KUPONU" result card shows. Everything here comes from stored data. */
export interface TicketCardView {
  dateText: string;
  serial: string;
  betLine: string;
  legs: { key: number; label: string; horseName: string }[];
  /** "%55.3" | "…" | "—" */
  probValue: string;
  probDetail: string;
  maxWin: string;
  /** Shown only when the coupon was saved by an older version that did not store its result. */
  legacyNote?: string;
}

/** Result snapshot stored with a coupon at save time (plain JSON, Firestore-safe: no undefined). */
export interface StoredResult {
  v: 1;
  at: string;
  serial: string;
  betType: string;
  ordered: boolean;
  legs: { i: number; horseName: string }[];
  prob: { prob: number; ciLow: number; ciHigh: number; sims: number } | null;
  /** "4.19" for unordered bets, null when the card shows "—". */
  maxWin: string | null;
}

export const pctText = (p: number) => (p >= 0.9995 ? '>99.9' : p < 0.0005 ? '<0.1' : (p * 100).toFixed(1));
const locale = (lang: string) => (lang === 'tr' ? 'tr-TR' : lang === 'en' ? 'en-GB' : 'es-ES');

export function legLabel(i: number, ordered: boolean, lang: string, legWord: string): string {
  if (ordered) return lang === 'tr' ? `${i}. Sıra` : lang === 'es' ? `Posición ${i}` : `Position ${i}`;
  if (lang === 'en') return `Leg ${i}`;
  return `${i}. ${legWord}`;
}

export function probDetailText(p: { prob: number; ciLow: number; ciHigh: number; sims: number }, betId: string, lang: string): string {
  const name = betName(betId, lang, betId);
  const sims = p.sims.toLocaleString(locale(lang));
  return lang === 'tr'
    ? `${name} · ${sims} simülasyon · %95 aralık ${fmtPct(pctText(p.ciLow), lang)}–${fmtPct(pctText(p.ciHigh), lang)}`
    : `${name} · ${sims} simulations · 95% interval ${fmtPct(pctText(p.ciLow), lang)}–${fmtPct(pctText(p.ciHigh), lang)}`;
}

export function createdAtMs(c: unknown): number | null {
  const o = c as any;
  if (!o) return null;
  if (typeof o.toMillis === 'function') return o.toMillis();
  if (typeof o.toDate === 'function') return o.toDate().getTime();
  if (typeof o.seconds === 'number') return o.seconds * 1000;
  const ms = Date.parse(String(o));
  return Number.isFinite(ms) ? ms : null;
}

const num = (x: unknown): number | null => {
  const n = typeof x === 'number' ? x : Number(String(x ?? '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};

/**
 * Builds the read-only card for a saved coupon. Never recalculates anything:
 * new coupons use their stored result; older ones show what was saved (bet type, horses, return) and say that no result was stored.
 */
export function savedTicketView(
  ticket: SavedTicket & { result?: StoredResult | null },
  opts: { lang: string; legWord: string; horseName?: (id: string) => string | undefined },
): TicketCardView {
  const { lang, legWord } = opts;
  const r = ticket.result && ticket.result.v === 1 ? ticket.result : null;
  const betId = r?.betType || ticket.betType || '';
  const spec = betId ? (BET_SPECS as Record<string, { tr: string; ordered: boolean }>)[betId] : undefined;
  const betLine = betId ? betName(betId, lang, spec?.tr || betId) : String(ticket.raceLabel || ticket.title || '—');
  const ms = r ? Date.parse(r.at) : createdAtMs(ticket.createdAt);
  const dateText = ms != null && Number.isFinite(ms) ? new Date(ms).toLocaleDateString(locale(lang)) : '—';

  if (r) {
    return {
      dateText,
      serial: r.serial || '—',
      betLine,
      legs: r.legs.map((l) => ({ key: l.i, label: legLabel(l.i, r.ordered, lang, legWord), horseName: l.horseName })),
      probValue: r.prob ? fmtPct(pctText(r.prob.prob), lang) : '—',
      probDetail: r.prob ? probDetailText(r.prob, betId, lang) : '',
      maxWin: r.maxWin == null ? '—' : `${r.maxWin} TL`,
    };
  }

  const ordered = !!spec?.ordered;
  const objs = legacyLegObjects(ticket);
  let legs: TicketCardView['legs'] = [];
  if (objs) {
    legs = objs.map((l, i) => ({ key: i + 1, label: l.label || legLabel(i + 1, ordered, lang, legWord), horseName: String(l.horseName || '') }));
  } else {
    const legsArr = Array.isArray(ticket.legs) && Array.isArray((ticket.legs as unknown[])[0]) ? (ticket.legs as string[][]) : null;
    const sel = Array.isArray(ticket.selections) && ticket.selections.length ? ticket.selections : legsArr || horseNameGroupsFromTicket(ticket) || [];
    const nameOf = (id: string) => opts.horseName?.(id) || id;
    legs = sel.map((g, i) => ({ key: i + 1, label: legLabel(i + 1, ordered, lang, legWord), horseName: g.map(nameOf).join(', ') })).filter((l) => l.horseName);
  }
  const win = num(ticket.potentialReturn);
  return {
    dateText,
    serial: '—',
    betLine,
    legs,
    probValue: '—',
    probDetail: '',
    maxWin: ordered || win == null ? '—' : `${win.toFixed(2)} TL`,
    legacyNote: lang === 'tr'
      ? 'Bu kupon eski sürümde kaydedildi; olasılık sonucu saklanmadığı için gösterilemiyor (yeniden hesaplanmaz).'
      : 'This coupon was saved by an older version; its probability result was not stored, so it cannot be shown (nothing is recalculated).',
  };
}
