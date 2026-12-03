import { LayoutDashboard, Users, Trophy, Settings, Activity, Crown, Ticket, Layers, ShieldAlert } from 'lucide-react';
import { SubscriptionPlan } from '../types';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { APP_IMAGES } from '../assets/images';

export function Sidebar({ 
  isOpen, 
  setIsOpen,
  activeTab,
  setActiveTab,
  subscriptionPlan,
  onBackToLanding,
  onOpenAdmin,
  isAdmin = false
}: { 
  isOpen: boolean, 
  setIsOpen: (val: boolean) => void,
  activeTab: string,
  setActiveTab: (tab: string) => void,
  subscriptionPlan: SubscriptionPlan,
  onBackToLanding: () => void,
  onOpenAdmin: () => void,
  isAdmin?: boolean
}) {
  const { t, L } = useLanguage();
  const { testPremium } = useAuth();
  
  // MVP #9: international-only tabs (yearly bulletin / world map) removed from sidebar
  const menuItems = [
    { id: 'dashboard', name: t('sidebar.dashboard'), icon: <LayoutDashboard size={20} /> },
    { id: 'program', name: t('sidebar.program'), icon: <Layers size={20} /> },
    { id: 'profiles', name: t('sidebar.profiles'), icon: <Users size={20} /> },
    { id: 'live', name: t('sidebar.live'), icon: <Trophy size={20} /> },
    { id: 'analysis', name: t('sidebar.analysis'), icon: <Activity size={20} /> },
    { id: 'tickets', name: t('sidebar.tickets'), icon: <Ticket size={20} /> },
    { id: 'settings', name: t('sidebar.settings'), icon: <Settings size={20} /> },
    { id: 'subscription', name: t('sidebar.subscription'), icon: <Crown size={20} className={subscriptionPlan === 'premium' ? "text-amber-400" : ""} /> },
  ];

  return (
    <>
      {/* Mobile Overlay */}
      {isOpen && (
        <div 
          className="fixed inset-0 bg-gray-900/50 z-40 lg:hidden"
          onClick={() => setIsOpen(false)}
        />
      )}
      
      {/* Sidebar */}
      <aside className={`fixed inset-y-0 left-0 z-50 w-72 bg-[#0F172A] border-r-0 text-gray-300 transition-transform duration-300 ease-in-out lg:translate-x-0 lg:static lg:w-72 flex flex-col ${isOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="h-24 flex items-center px-6 border-b border-gray-800 bg-[#0F172A]">
          <div className="flex items-center gap-3">
            {/* Google Drive resimlerinin direkt linklerde daha düzgün çalışması için lh3.googleusercontent.com kullanıyoruz ve arka planı beyaz yapıyoruz */}
            <div className="w-14 h-14 shrink-0 flex items-center justify-center bg-white rounded-xl shadow-sm border border-gray-700 p-1 overflow-hidden">
              <img referrerPolicy="no-referrer" src={APP_IMAGES.logo} alt="GallopX Logo" className="w-full h-full object-contain" />
            </div>
            <div className="flex flex-col leading-none">
              <span className="font-black text-2xl tracking-tight text-white">Gallop<span className="text-blue-500">X</span></span>
              <span className="text-blue-500 text-[10px] font-bold uppercase tracking-widest mt-1">Intelligence</span>
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto py-6 px-4">
          <div className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-3 px-3">{t('sidebar.menu')}</div>
          <nav className="flex flex-col gap-1.5">
            {menuItems.map((item) => (
              <button
                key={item.id}
                data-testid={`nav-${item.id}`}
                onClick={() => {
                  setActiveTab(item.id);
                  setIsOpen(false);
                }}
                className={`flex items-center gap-3 w-full text-left px-4 py-3 rounded-xl transition-colors font-semibold text-sm ${
                  activeTab === item.id 
                    ? 'bg-blue-500/10 text-blue-400' 
                    : 'text-gray-400 hover:bg-gray-800/50 hover:text-white'
                }`}
              >
                {item.icon}
                {item.name}
              </button>
            ))}
          </nav>

          <div className="mt-8 px-3 flex flex-col gap-2">
            {isAdmin && (
            <button
              onClick={() => {
                onOpenAdmin();
                setIsOpen(false);
              }}
              className="w-full flex items-center gap-3 px-4 py-3 rounded-xl border border-red-500/20 bg-red-500/10 text-red-500 hover:bg-red-500/20 transition-all text-sm font-bold"
            >
              <ShieldAlert size={18} />
              {t('admin.panel')}
            </button>
            )}
            <button
              onClick={() => {
                onBackToLanding();
                setIsOpen(false);
              }}
              className="w-full flex items-center gap-3 px-4 py-3 rounded-xl border border-white/5 hover:bg-white/5 text-gray-400 hover:text-white transition-all text-sm font-bold"
            >
              <Activity size={18} />
              {t('sidebar.landing')}
            </button>
          </div>
        </div>
        
        <div className="p-4 border-t border-gray-800 bg-[#0F172A]">
          <div className="flex items-center gap-3 px-3 py-2.5 bg-gray-800/50 rounded-xl border border-gray-700/50">
            <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center text-white font-bold text-sm shrink-0 shadow-sm">
              AD
            </div>
            <div className="flex flex-col truncate">
              <span className="text-sm font-bold text-white truncate">{t('sidebar.analystDemo')}</span>
              <span className={`text-xs font-semibold ${subscriptionPlan === 'premium' ? 'text-sky-400' : subscriptionPlan === 'standard' ? 'text-amber-500' : 'text-emerald-400'} uppercase tracking-widest text-[10px]`}>
                {subscriptionPlan === 'premium' ? t('app.premiumPlan') : subscriptionPlan === 'standard' ? t('app.standardPlan') : t('app.freePlan')}
              </span>
              {testPremium && <span data-testid="test-premium-note" className="text-[10px] font-medium text-gray-400 truncate">{L('Test süresince premium açık', 'Premium unlocked during testing')}</span>}
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
