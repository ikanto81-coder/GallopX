import { useEffect, useState } from 'react';
import { Ticket as TicketIcon, Clock, TrendingUp, X, RefreshCw, Trash2, LogIn } from 'lucide-react';
import { collection, query, where, getDocs, deleteDoc, doc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { BET_SPECS } from '../lib/coupon-prob';
import {
  deleteLocalTicket,
  listLocalTickets,
  horseNameGroupsFromTicket,
  openSavedCoupon,
  requestOpenSaved,
  type ProgramHorse,
  type ProgramRace,
  type SavedTicket,
} from '../lib/saved-ticket';

export function MyTickets({ races = [], horses = [] }: { races?: ProgramRace[]; horses?: ProgramHorse[] }) {
  const { t } = useLanguage();
  const { user, isAdmin, loading: authLoading } = useAuth();
  const [tickets, setTickets] = useState<SavedTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [openError, setOpenError] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading) return;
    fetchTickets();
    const onLocal = () => setTickets((prev) => mergeTickets(prev, listLocalTickets()));
    window.addEventListener('gx-saved-tickets', onLocal);
    return () => window.removeEventListener('gx-saved-tickets', onLocal);
  }, [user, authLoading]);

  const mergeTickets = (remote: SavedTicket[], local: SavedTicket[]) => {
    const seen = new Set<string>();
    const out: SavedTicket[] = [];
    for (const row of [...local, ...remote]) {
      const key = row.id || JSON.stringify([row.betType, row.raceIds, row.selections, row.createdAt]);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(row);
    }
    return out;
  };

  const fetchTickets = async () => {
    const local = listLocalTickets();
    if (!user) {
      setTickets(local);
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      const q = query(
        collection(db, 'saved_tickets'),
        where('userId', '==', user.uid),
      );
      const querySnapshot = await getDocs(q);
      const fetchedTickets = querySnapshot.docs.map(d => ({
        id: d.id,
        ...d.data()
      })) as SavedTicket[];
      fetchedTickets.sort((a: any, b: any) => {
        const ta = a.createdAt?.toMillis?.() ?? (a.createdAt?.seconds ? a.createdAt.seconds * 1000 : Date.parse(String(a.createdAt || '')) || 0);
        const tb = b.createdAt?.toMillis?.() ?? (b.createdAt?.seconds ? b.createdAt.seconds * 1000 : Date.parse(String(b.createdAt || '')) || 0);
        return tb - ta;
      });
      setTickets(mergeTickets(fetchedTickets, local));
    } catch (e) {
      console.error("Error fetching tickets:", e);
      setTickets(local);
    } finally {
      setLoading(false);
    }
  };

  const deleteTicket = async (id: string) => {
    deleteLocalTicket(id);
    setTickets((prev) => prev.filter(t => t.id !== id));
    if (!user || String(id).startsWith('local-')) return;
    try {
      await deleteDoc(doc(db, 'saved_tickets', id));
    } catch (e) {
      console.error("Error deleting ticket:", e);
    }
  };

  const openTicket = (ticket: SavedTicket) => {
    const r = openSavedCoupon(ticket, races || [], Date.now(), horses || []);
    if (!r.ok) { setOpenError(r.message); return; }
    setOpenError(r.message || null);
    requestOpenSaved(r);
  };

  const legCells = (ticket: SavedTicket) => {
    const sel = Array.isArray(ticket.selections) ? ticket.selections : (Array.isArray(ticket.legs) && Array.isArray((ticket.legs as any)[0]) ? ticket.legs as string[][] : []);
    if (sel.length) return sel;
    return horseNameGroupsFromTicket(ticket) || [];
  };

  const typeLabel = (ticket: SavedTicket) => {
    const bt = ticket.betType && (BET_SPECS as any)[ticket.betType];
    return bt?.tr || ticket.betType || '';
  };

  if (authLoading || loading) {
    return (
      <div className="flex flex-col items-center justify-center p-12">
        <RefreshCw className="animate-spin text-indigo-500 mb-4" size={32} />
        <p className="text-gray-500 font-medium">{t('tickets.loading')}</p>
      </div>
    );
  }

  if (!user && tickets.length === 0) {
    return (
      <div className="bg-white rounded-3xl shadow-sm border border-gray-200 p-6">
        <div className="text-center p-12 bg-gray-50 rounded-2xl border border-dashed border-gray-200">
          <LogIn size={48} className="mx-auto text-indigo-300 mb-4" />
          <h3 className="text-lg font-bold text-gray-700">
            {isAdmin ? 'Admin oturumu' : t('auth.loginRequiredTitle')}
          </h3>
          <p className="text-sm text-gray-500 mt-2">
            {isAdmin
              ? 'Bulut biletleri Firebase hesabı gerektirir. Admin girişi ile Firestore bileti kaydedilmez.'
              : t('auth.loginRequiredTickets')}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-3xl shadow-sm border border-gray-200 p-6">
      <div className="flex items-center justify-between mb-6 border-b border-gray-100 pb-4">
        <div>
          <h2 className="text-2xl font-black text-gray-900 flex items-center gap-2">
            <TicketIcon size={24} className="text-indigo-600" />
            {t('tickets.savedTitle')}
          </h2>
          <p className="text-sm font-medium text-gray-500 mt-1">
            {t('tickets.savedDesc')}
          </p>
        </div>
        <button 
          onClick={fetchTickets}
          className="w-10 h-10 rounded-full bg-gray-50 flex items-center justify-center text-gray-500 hover:text-indigo-600 transition"
        >
          <RefreshCw size={18} />
        </button>
      </div>

      {openError && (
        <div data-testid="saved-coupon-error" className="mb-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-bold text-amber-950">
          {openError}
        </div>
      )}

      {tickets.length === 0 ? (
        <div className="text-center p-12 bg-gray-50 rounded-2xl border border-dashed border-gray-200">
          <TicketIcon size={48} className="mx-auto text-gray-300 mb-4" />
          <h3 className="text-lg font-bold text-gray-700">{t('tickets.emptyTitle')}</h3>
          <p className="text-sm text-gray-500 mt-2">{t('tickets.emptyDesc')}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {tickets.map(ticket => (
            <div key={ticket.id} data-testid="saved-ticket" className="bg-gradient-to-br from-indigo-50 to-white rounded-2xl border border-indigo-100 p-5 relative overflow-hidden group">
              <div className="absolute top-0 right-0 p-3 bg-indigo-500 rounded-bl-xl text-white font-bold text-xs">
                {(Number(ticket.odds) || 0).toFixed(2)}x
              </div>

              <div className="flex items-center gap-2 text-xs font-bold text-gray-400 mb-2 uppercase tracking-wider">
                <Clock size={14} />
                {(ticket as any).createdAt?.toDate ? (ticket as any).createdAt.toDate().toLocaleString() : t('tickets.justNow')}
              </div>
              <div className="text-xs font-black text-indigo-800 mb-3">
                {typeLabel(ticket)}{ticket.raceLabel ? ` · ${ticket.raceLabel}` : ''}
              </div>

              <button
                type="button"
                data-testid="open-saved-ticket"
                onClick={() => openTicket(ticket)}
                className="w-full text-left"
                title="Kuponu simülatörde aç"
              >
                <div className="grid grid-cols-6 gap-2 mb-4">
                  {legCells(ticket).map((leg: string[], idx: number) => (
                    <div key={idx} className="flex flex-col gap-1 items-center bg-white p-2 rounded-lg border border-indigo-50">
                      <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">{t('tickets.legPrefix')} {idx + 1}</span>
                      {leg.length > 0 ? (
                        <span className="text-xs font-black text-indigo-900 bg-indigo-100 px-1.5 py-0.5 rounded">{leg.join(',')}</span>
                      ) : (
                        <X size={14} className="text-gray-300 mt-0.5" />
                      )}
                    </div>
                  ))}
                </div>
                <p className="text-[11px] font-bold text-indigo-700 mb-2">Tıkla: bu kuponu simülatörde aç ve çalıştır</p>
              </button>

              <div className="flex items-center justify-between mt-1 pt-4 border-t border-indigo-100/60">
                <div>
                   <p className="text-xs font-bold text-gray-400">{t('tickets.spent')}</p>
                   <p className="font-mono font-bold text-gray-700">₺{(Number(ticket.cost) || 0).toFixed(2)}</p>
                </div>
                <div className="flex items-center gap-4">
                  <div className="text-right">
                    <p className="text-xs font-bold text-emerald-600 flex items-center gap-1 justify-end">
                      <TrendingUp size={12} />
                      {t('tickets.potentialReturn')}
                    </p>
                    <p className="font-mono text-lg font-black text-emerald-600">₺{(Number(ticket.potentialReturn) || 0).toLocaleString()}</p>
                  </div>
                  <button 
                    onClick={() => ticket.id && deleteTicket(ticket.id)}
                    className="p-2.5 bg-red-50 text-red-500 rounded-xl transition-colors hover:bg-red-500 hover:text-white"
                    title={t('tickets.delete')}
                    data-testid="delete-saved-ticket"
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
