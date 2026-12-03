import type { ReactNode } from 'react';
import { SimulationLegalNotice } from './SimulationLegalNotice';
import { useLanguage } from '../context/LanguageContext';
import { labelL } from './CouponProbability';
import type { TicketCardView } from '../lib/ticket-view';

/**
 * "TJK SİMÜLASYON KUPONU" result card. Used by the simulator popup (with Save + Close)
 * and by the read-only view of a saved coupon (Close only).
 */
export function SimulationTicketCard({ view, actions, notice, probTestId = 'ticket-prob' }: {
  view: TicketCardView;
  actions: ReactNode;
  /** e.g. the "log in to save" prompt (popup only) */
  notice?: ReactNode;
  probTestId?: string;
}) {
  const { t, language, L } = useLanguage();
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div role="dialog" aria-modal="true" aria-label={t('ticket.simTitle')} className="bg-white rounded-3xl w-full max-w-md shadow-2xl overflow-hidden relative pb-6 border border-indigo-200 max-h-[90vh] flex flex-col">
        <div className="overflow-y-auto w-full">
          <div className="bg-amber-50 p-6 border-b-2 border-dashed border-indigo-300 relative text-center">
            <div className="font-mono font-black text-indigo-900 text-xl tracking-widest border-b border-indigo-200 pb-2 mb-2 inline-block">{t('ticket.simTitle')}</div>
            <div className="mb-3 text-left">
              <SimulationLegalNotice variant="inline" className="bg-slate-900 text-[11px]" />
            </div>
            <div className="text-base font-mono font-black text-indigo-900 mb-1">{t('ticket.date')}: {view.dateText}</div>
            <div data-testid="ticket-serial" className="text-base font-mono font-black text-indigo-900 mb-4">{t('ticket.serialNo')}: {view.serial}</div>

            <div className="bg-white/90 rounded-xl p-4 text-left border border-indigo-200 shadow-sm">
              <div className="font-black text-indigo-900 mb-3 border-b border-indigo-200 pb-2 text-base uppercase tracking-wide">{t('ticket.betType')}: {view.betLine}</div>
              {view.legs.map((leg) => (
                <div key={leg.key} className="flex justify-between items-center py-2.5 border-b border-indigo-100 last:border-0 font-mono text-base">
                  <span className="font-black text-indigo-900 shrink-0">{leg.label}</span>
                  <span className="font-black text-indigo-700 text-right text-sm ml-4 leading-tight">{leg.horseName}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="p-6 bg-white text-center pb-8 relative shrink-0">
            <div className="flex justify-between items-center bg-indigo-50 rounded-xl p-4 border border-indigo-100 mb-6 shadow-inner">
              <div className="text-left">
                <div className="text-sm font-black text-indigo-900 uppercase tracking-wider mb-1">{L('Kupon isabet olasılığı', 'Coupon hit probability')}</div>
                <div data-testid={probTestId} className="text-3xl font-black text-emerald-600">{view.probValue}</div>
                <div className="text-[10px] font-medium text-gray-500 max-w-[11rem] leading-tight">{view.probDetail}</div>
                <div className="text-[10px] font-bold text-amber-700">{labelL(language)}</div>
              </div>
              <div className="text-right">
                <div className="text-sm font-black text-indigo-900 uppercase tracking-wider mb-1">{t('ticket.maxWin')}</div>
                <div className="text-xl font-black text-indigo-700">{view.maxWin}</div>
              </div>
            </div>
            {view.legacyNote && <div data-testid="saved-legacy-note" className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-bold text-amber-900">{view.legacyNote}</div>}
            {notice}
            <div className="flex gap-2">{actions}</div>
          </div>

          {/* Ticket zig-zag borders at bottom */}
          <div className="absolute bottom-0 left-0 right-0 h-4 w-full"
               style={{ backgroundImage: 'radial-gradient(circle at 10px 16px, transparent 10px, #ffffff 11px)', backgroundSize: '20px 20px', backgroundPosition: '-10px -2px' }}>
          </div>
        </div>
      </div>
    </div>
  );
}
