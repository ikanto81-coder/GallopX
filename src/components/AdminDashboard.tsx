import { useState, useEffect } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { ShieldAlert, AlertTriangle, Database, RefreshCw, X, FileCode2, Menu } from 'lucide-react';
import axios from 'axios';
import { auth } from '../lib/firebase';
import { apiUrl } from '../lib/api';

interface PreorderRow { name: string; email: string; plan: string; createdAt: string }

interface AdminDashboardProps {
  onClose: () => void;
  onLogout?: () => void | Promise<void>;
  systemErrors: any[];
  onClearErrors: () => void;
}

export function AdminDashboard({ onClose, onLogout, systemErrors, onClearErrors }: AdminDashboardProps) {
  const { t, L } = useLanguage();
  const [activeTab, setActiveTab] = useState('errors');
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);

  // API State
  const [hybridData, setHybridData] = useState<any>(null);
  const [hybridLoading, setHybridLoading] = useState(false);

  const [tp, setTp] = useState<{ enabled: boolean; active: boolean; endsAt: string | null } | null>(null);
  const [tpEnd, setTpEnd] = useState('');
  const [tpMsg, setTpMsg] = useState('');
  const tpHeaders = async () => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    const tok = await auth.currentUser?.getIdToken().catch(() => undefined);
    if (tok) headers.Authorization = `Bearer ${tok}`;
    return headers;
  };
  const loadTp = async () => {
    try {
      const res = await fetch(apiUrl('/api/admin/test-premium'), { credentials: 'include', headers: await tpHeaders() });
      const d = await res.json();
      if (d.ok) setTp({ enabled: !!d.enabled, active: !!d.active, endsAt: d.endsAt || null });
    } catch { /* ignore */ }
  };
  const saveTp = async (enabled: boolean) => {
    setTpMsg('');
    try {
      const body: Record<string, unknown> = { enabled };
      if (enabled && tpEnd) body.endsAt = new Date(tpEnd).toISOString();
      const res = await fetch(apiUrl('/api/admin/test-premium'), { method: 'POST', credentials: 'include', headers: await tpHeaders(), body: JSON.stringify(body) });
      const d = await res.json();
      if (d.ok) { setTp({ enabled: !!d.enabled, active: !!d.active, endsAt: d.endsAt || null }); setTpMsg(L('Kaydedildi', 'Saved')); }
      else setTpMsg(String(d.error || 'error'));
    } catch { setTpMsg('error'); }
  };
  useEffect(() => { if (activeTab === 'testpremium') void loadTp(); }, [activeTab]);

  const [preorders, setPreorders] = useState<{ count: number; items: PreorderRow[] } | null>(null);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const headers: Record<string, string> = {};
        const tok = await auth.currentUser?.getIdToken().catch(() => undefined);
        if (tok) headers.Authorization = `Bearer ${tok}`;
        const res = await fetch(apiUrl('/api/admin/preorders'), { credentials: 'include', headers });
        const data = await res.json();
        if (!cancelled && data.ok) setPreorders({ count: data.count, items: data.items || [] });
      } catch { /* ignore */ }
    })();
    return () => { cancelled = true; };
  }, [activeTab]);

  useEffect(() => {
    if (activeTab === 'api') {
      setHybridLoading(true);
      axios.get(`/api/hybrid-data/türkiye`)
        .then(res => setHybridData(res.data))
        .catch(err => console.error(err))
        .finally(() => setHybridLoading(false));
    }
  }, [activeTab]);

  return (
    <div className="fixed inset-0 bg-gray-900/90 z-[60] flex items-center justify-center p-4 lg:p-12 backdrop-blur-md">
      <div className="bg-white rounded-[2rem] w-full max-w-6xl h-full max-h-[900px] flex flex-col shadow-2xl overflow-hidden border border-gray-200">
        
        {/* Header */}
        <div className="bg-gray-900 text-white p-6 flex items-center justify-between shrink-0 z-10 shadow-sm relative">
          <div className="flex items-center gap-4">
            <button 
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              className="p-2 hover:bg-white/10 rounded-xl transition-colors text-gray-400 hover:text-white"
            >
              <Menu size={24} />
            </button>
            <div className="w-12 h-12 bg-red-500/20 text-red-400 rounded-xl flex items-center justify-center">
              <ShieldAlert size={24} />
            </div>
            <div>
              <h2 className="text-xl font-black">{t('admin.title')}</h2>
              <p className="text-gray-400 text-xs font-mono mt-1">{t('admin.userRole')}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {onLogout && (
              <button
                type="button"
                onClick={() => void onLogout()}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-black transition-colors"
              >
                Çıkış Yap
              </button>
            )}
            <button 
              onClick={onClose}
              className="p-2 hover:bg-white/10 rounded-full transition-colors text-gray-400 hover:text-white"
            >
              <X size={24} />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 flex overflow-hidden relative">
          
          {/* Sidebar Menu */}
          <div className={`bg-gray-50 border-r border-gray-200 p-4 flex flex-col gap-2 shrink-0 transition-all duration-300 ease-in-out ${isSidebarOpen ? 'w-64 translate-x-0' : 'w-0 -translate-x-full opacity-0 p-0 overflow-hidden'}`}>
            <button 
              onClick={() => { setActiveTab('errors'); setIsSidebarOpen(false); }}
              className={`flex items-center gap-3 px-4 py-3 rounded-xl font-bold text-sm transition-colors whitespace-nowrap ${activeTab === 'errors' ? 'bg-red-100 text-red-700' : 'text-gray-600 hover:bg-gray-200'}`}
            >
              <AlertTriangle size={18} className="shrink-0" />
              {t('admin.tab.errors')}
            </button>
            <button
              onClick={() => { setActiveTab('preorders'); setIsSidebarOpen(false); }}
              data-testid="admin-preorders-tab"
              className={`flex items-center gap-3 px-4 py-3 rounded-xl font-bold text-sm transition-colors whitespace-nowrap ${activeTab === 'preorders' ? 'bg-amber-100 text-amber-700' : 'text-gray-600 hover:bg-gray-200'}`}
            >
              {t('admin.preorders')} ({preorders?.count ?? '…'})
            </button>
            <button
              onClick={() => { setActiveTab('testpremium'); setIsSidebarOpen(false); }}
              data-testid="admin-testpremium-tab"
              className={`flex items-center gap-3 px-4 py-3 rounded-xl font-bold text-sm transition-colors whitespace-nowrap ${activeTab === 'testpremium' ? 'bg-sky-100 text-sky-700' : 'text-gray-600 hover:bg-gray-200'}`}
            >
              Test Premium
            </button>
            <button 
              onClick={() => { setActiveTab('db'); setIsSidebarOpen(false); }}
              className={`flex items-center gap-3 px-4 py-3 rounded-xl font-bold text-sm transition-colors whitespace-nowrap ${activeTab === 'db' ? 'bg-blue-100 text-blue-700' : 'text-gray-600 hover:bg-gray-200'}`}
            >
              <Database size={18} className="shrink-0" />
              {t('admin.tab.db')}
            </button>
            <button 
              onClick={() => { setActiveTab('files'); setIsSidebarOpen(false); }}
              className={`flex items-center gap-3 px-4 py-3 rounded-xl font-bold text-sm transition-colors whitespace-nowrap ${activeTab === 'files' ? 'bg-emerald-100 text-emerald-700' : 'text-gray-600 hover:bg-gray-200'}`}
            >
              <FileCode2 size={18} className="shrink-0" />
              {t('admin.tab.files')}
            </button>
            <button 
              onClick={() => { setActiveTab('api'); setIsSidebarOpen(false); }}
              className={`flex items-center gap-3 px-4 py-3 rounded-xl font-bold text-sm transition-colors whitespace-nowrap ${activeTab === 'api' ? 'bg-purple-100 text-purple-700' : 'text-gray-600 hover:bg-gray-200'}`}
            >
              <RefreshCw size={18} className="shrink-0" />
              {t('admin.tab.api')}
            </button>
          </div>

          {/* Main Panel */}
          <div className="flex-1 bg-white p-8 overflow-y-auto">
            {activeTab === 'testpremium' && (
              <div data-testid="admin-testpremium-panel" className="max-w-md">
                <h3 className="text-2xl font-black text-gray-900 mb-2">Test Premium</h3>
                <p className="text-sm text-gray-600 mb-4">{L('Açıkken giriş yapmış her kullanıcı premium özelliklere sahip olur. Süre dolunca otomatik kapanır.', 'While on, every logged-in user gets premium features. Switches off automatically when the end date passes.')}</p>
                <div className="mb-4 text-sm font-bold">{tp?.active ? L('Durum: AÇIK', 'Status: ON') : L('Durum: KAPALI', 'Status: OFF')}{tp?.endsAt ? ` — ${L('bitiş', 'ends')}: ${new Date(tp.endsAt).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul' })}` : ''}</div>
                <label className="block text-xs font-bold text-gray-500 mb-1">{L('Bitiş tarihi (boş = 30 gün)', 'End date (empty = 30 days)')}</label>
                <input type="datetime-local" value={tpEnd} onChange={(e) => setTpEnd(e.target.value)} className="w-full border border-gray-300 rounded-lg px-3 py-2 mb-4 text-sm" />
                <div className="flex gap-2">
                  <button type="button" data-testid="admin-testpremium-on" onClick={() => void saveTp(true)} className="px-4 py-2 rounded-lg bg-emerald-600 text-white font-bold text-sm">{L('Aç', 'Turn on')}</button>
                  <button type="button" data-testid="admin-testpremium-off" onClick={() => void saveTp(false)} className="px-4 py-2 rounded-lg bg-gray-200 text-gray-800 font-bold text-sm">{L('Kapat', 'Turn off')}</button>
                </div>
                {tpMsg && <div className="mt-3 text-sm text-gray-600">{tpMsg}</div>}
              </div>
            )}
            {activeTab === 'preorders' && (
              <div>
                <h3 className="text-2xl font-black text-gray-900 mb-4">{t('admin.preorders')}: {preorders?.count ?? 0}</h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead><tr className="text-left text-gray-500"><th className="p-2">Ad</th><th className="p-2">E-posta</th><th className="p-2">Plan</th><th className="p-2">Tarih</th></tr></thead>
                    <tbody>
                      {(preorders?.items || []).map((r, i) => (
                        <tr key={i} className="border-t border-gray-100">
                          <td className="p-2">{r.name}</td><td className="p-2">{r.email}</td><td className="p-2">{r.plan}</td>
                          <td className="p-2 whitespace-nowrap">{new Date(r.createdAt).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul' })}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
            {activeTab === 'errors' && (
              <div className="flex flex-col gap-6">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-2xl font-black text-gray-900 mb-1">{t('admin.errors.title')}</h3>
                    <p className="text-sm font-medium text-gray-500">{t('admin.errors.desc')}</p>
                  </div>
                  <button 
                    onClick={onClearErrors}
                    className="bg-red-50 text-red-600 border border-red-200 px-4 py-2 text-sm font-bold rounded-lg hover:bg-red-100 transition"
                  >
                    {t('admin.errors.clear')}
                  </button>
                </div>
                
                <div className="bg-gray-900 rounded-2xl p-6 font-mono text-sm text-gray-300 flex flex-col gap-3">
                  {systemErrors.map((log) => (
                    <div key={log.id} className="flex flex-col sm:flex-row gap-2 border-b border-gray-800 pb-3 last:border-0 last:pb-0">
                      <div className="w-24 shrink-0 text-gray-500">[{log.time}]</div>
                      <div className="w-32 shrink-0 text-amber-400 font-bold">{log.source}</div>
                      <div className="flex-1 text-gray-100">{log.message}</div>
                      <div className="w-16 shrink-0 text-right text-red-400 font-bold">ERR:{log.status}</div>
                    </div>
                  ))}
                  {systemErrors.length === 0 && (
                    <div className="text-center text-gray-500 py-4">{t('admin.errors.empty')}</div>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'db' && (
              <div className="text-center py-20 text-gray-500">
                <Database size={48} className="mx-auto mb-4 opacity-20" />
                <h3 className="text-xl font-bold">{t('admin.db.title')}</h3>
                <p className="text-sm mt-2">{t('admin.db.desc')}</p>
              </div>
            )}

            {activeTab === 'files' && (
              <div className="text-center py-20 text-gray-500">
                <FileCode2 size={48} className="mx-auto mb-4 opacity-20" />
                <h3 className="text-xl font-bold">Admin file tools disabled</h3>
                <p className="text-sm mt-2 max-w-md mx-auto">
                  The unauthenticated filesystem browser has been removed. File admin tools will return after real RBAC is in place.
                </p>
              </div>
            )}

            {activeTab === 'api' && (
              <div className="flex flex-col gap-6">
                <div>
                  <h3 className="text-xl font-bold">{t('admin.api.title')}</h3>
                  <p className="text-sm mt-2 text-gray-500">{t('admin.api.desc')}</p>
                </div>
                
                <div className="bg-gray-900 rounded-3xl border border-gray-800 p-6 shadow-sm text-white mt-4">
                  <div className="flex items-center gap-2 mb-4">
                    <div className="p-2 bg-indigo-500 rounded-xl text-white">
                      <RefreshCw size={20} className={hybridLoading ? "animate-spin" : ""} />
                    </div>
                    <div>
                      <h3 className="font-black text-white text-lg">Hibrit Veri Entegrasyonu</h3>
                      <p className="text-xs font-bold text-indigo-400 uppercase tracking-widest">Scraping & Caching Proxy</p>
                    </div>
                  </div>

                  {hybridData ? (
                    <div className="mt-4 flex flex-col gap-4">
                       <div className="bg-gray-800/50 rounded-xl p-3 border border-gray-700">
                         <div className="flex justify-between items-center mb-1">
                           <span className="text-[10px] font-bold text-gray-400 uppercase">Veri Sağlayıcı (Maliyet Optimize)</span>
                           <RefreshCw size={14} className="text-yellow-400" />
                         </div>
                         <p className="text-sm font-black text-indigo-300 leading-tight">{hybridData.provider}</p>
                       </div>
                       
                       <div className="bg-gray-800/50 rounded-xl p-3 border border-gray-700">
                         <span className="text-[10px] font-bold text-gray-400 uppercase mb-1 block">Son Senkronizasyon Logu</span>
                         <p className="text-xs font-medium text-gray-300 font-mono leading-relaxed">
                           {'> '} {hybridData.data?.message}<br/>
                           {'> '} Önbellek Bellek TTL: 15 Gömülü Bekleme<br/>
                           {'> '} Durum: <span className="text-emerald-400">{hybridData.data?.status}</span>
                         </p>
                       </div>

                       <div className="flex gap-2">
                          <span className="bg-yellow-500/20 text-yellow-500 text-xs px-2 py-1 rounded-md font-bold border border-yellow-500/30 flex items-center gap-1">
                            <Database size={12} /> Redis Proxy Aktif
                          </span>
                       </div>
                    </div>
                  ) : (
                    <p className="text-sm text-gray-500">Entegrasyon verisi bekleniyor...</p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
