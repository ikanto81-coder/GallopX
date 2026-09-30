import { Settings2, Bell, Cpu, Globe, Moon, Shield, Save, Lock, Languages } from 'lucide-react';
import { useState } from 'react';
import { SubscriptionPlan } from '../types';
import { useLanguage } from '../context/LanguageContext';
import { canUsePremiumFeatures } from '../lib/features';

interface Props {
  isDarkMode: boolean;
  onToggleDarkMode: () => void;
  subscriptionPlan: SubscriptionPlan;
  /** Only admins may change AI motor toggles (not unlocked by growth/plan). */
  isAdmin?: boolean;
}

export function SettingsPanel({ isDarkMode, onToggleDarkMode, subscriptionPlan, isAdmin = false }: Props) {
  const { t, language, setLanguage } = useLanguage();
  const [saveStatus, setSaveStatus] = useState<string | null>(null);
  
  const handleSave = () => {
    setSaveStatus(t('settings.saved'));
    setTimeout(() => setSaveStatus(null), 3000);
  };

  // Growth mode unlocks standard locks only; premium stays plan-gated
  // AI motor section is admin-only — never unlocked via GROWTH_MODE / canUseStandardFeatures
  const isPremium = canUsePremiumFeatures(subscriptionPlan);
  const canEditAiMotor = isAdmin;

  return (
    <div className="flex flex-col gap-6 h-full max-w-4xl">
      <div>
        <h2 className="text-2xl font-black text-gray-900 mb-1 tracking-tight">{t('settings.title')}</h2>
        <p className="text-sm font-medium text-gray-500">{t('settings.desc')}</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* AI Motor Ayarları — admin only */}
        <div className={`bg-white rounded-3xl border border-gray-200 p-6 shadow-sm ${!canEditAiMotor ? 'relative' : ''}`}>
          <h3 className="text-lg font-black text-gray-900 mb-2 flex items-center gap-2">
            <Cpu className="text-indigo-500" size={20} />
            {t('settings.aiEngine')}
            {!canEditAiMotor && <Lock size={16} className="text-gray-400" />}
          </h3>
          {!canEditAiMotor && (
            <p className="text-xs font-medium text-amber-700 bg-amber-50 border border-amber-100 rounded-xl px-3 py-2 mb-4">
              AI motor ayarları yalnızca yönetici tarafından değiştirilebilir
            </p>
          )}
          
          <div className={`space-y-5 ${!canEditAiMotor ? 'opacity-60 pointer-events-none' : ''}`}>
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-2">{t('settings.simulationAccuracy')}</label>
              <select 
                defaultValue={t('settings.balancedModel')} 
                disabled={!canEditAiMotor}
                className="w-full bg-gray-50 border border-gray-200 text-gray-900 text-sm rounded-xl focus:ring-indigo-500 focus:border-indigo-500 block p-3 font-medium disabled:cursor-not-allowed"
              >
                <option>{t('settings.fastModel')}</option>
                <option>{t('settings.balancedModel')}</option>
                <option>{t('settings.deepModel')}</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-2">{t('settings.riskFactors')}</label>
              <div className="space-y-2">
                <label className={`flex items-center gap-3 ${!canEditAiMotor ? 'opacity-50' : ''}`}>
                  <input type="checkbox" disabled={!canEditAiMotor} defaultChecked={canEditAiMotor} className="w-4 h-4 text-indigo-600 bg-gray-100 border-gray-300 rounded focus:ring-indigo-500" />
                  <span className="text-sm font-medium text-gray-700 flex items-center gap-1">{t('settings.weatherFactor')} {!canEditAiMotor && <Lock size={12} />}</span>
                </label>
                <label className={`flex items-center gap-3 ${!canEditAiMotor ? 'opacity-50' : ''}`}>
                  <input type="checkbox" disabled={!canEditAiMotor} defaultChecked={canEditAiMotor} className="w-4 h-4 text-indigo-600 bg-gray-100 border-gray-300 rounded focus:ring-indigo-500" />
                  <span className="text-sm font-medium text-gray-700 flex items-center gap-1">{t('settings.jockeyFactor')} {!canEditAiMotor && <Lock size={12} />}</span>
                </label>
                <label className={`flex items-center gap-3 ${!canEditAiMotor ? 'opacity-50' : ''}`}>
                  <input type="checkbox" disabled={!canEditAiMotor} className="w-4 h-4 text-indigo-600 bg-gray-100 border-gray-300 rounded focus:ring-indigo-500" />
                  <span className="text-sm font-medium text-gray-700 flex items-center gap-1">{t('settings.varianceFactor')} {!canEditAiMotor && <Lock size={12} />}</span>
                </label>
              </div>
            </div>
          </div>
        </div>

        {/* Bildirimler */}
        <div className="bg-white rounded-3xl border border-gray-200 p-6 shadow-sm">
          <h3 className="text-lg font-black text-gray-900 mb-6 flex items-center gap-2">
            <Bell className="text-rose-500" size={20} />
            {t('settings.notificationsTitle')}
          </h3>
          
          <div className="space-y-4">
            <div className="flex items-center justify-between p-3 bg-gray-50 rounded-xl border border-gray-100">
              <div>
                <span className="block text-sm font-bold text-gray-800">{t('settings.notifRaceStart')}</span>
                <span className="block text-xs font-medium text-gray-500 mt-0.5">{t('settings.notifRaceStart.desc')}</span>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input type="checkbox" value="" className="sr-only peer" defaultChecked />
                <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-indigo-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
              </label>
            </div>
            
            <div className="flex items-center justify-between p-3 bg-gray-50 rounded-xl border border-gray-100">
              <div>
                <span className="block text-sm font-bold text-gray-800">{t('settings.notifNews')}</span>
                <span className="block text-xs font-medium text-gray-500 mt-0.5">{t('settings.notifNews.desc')}</span>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input type="checkbox" value="" className="sr-only peer" defaultChecked />
                <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-rose-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-rose-500"></div>
              </label>
            </div>

            <div className={`flex items-center justify-between p-3 bg-gray-50 rounded-xl border border-gray-100 ${!isPremium ? 'opacity-50 relative overflow-hidden' : ''}`}>
              <div>
                <span className="block text-sm font-bold text-gray-800 flex items-center gap-1">{t('settings.notifFavor')} {!isPremium && <Lock size={12} />}</span>
                <span className="block text-xs font-medium text-gray-500 mt-0.5">{t('settings.notifFavor.desc')}</span>
              </div>
              <label className={`relative inline-flex items-center ${isPremium ? 'cursor-pointer' : 'cursor-not-allowed'}`}>
                <input type="checkbox" value="" disabled={!isPremium} className="sr-only peer" />
                <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-indigo-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
              </label>
            </div>
          </div>
        </div>

        {/* Görünüm & Bölge */}
        <div className="bg-white rounded-3xl border border-gray-200 p-6 shadow-sm md:col-span-2">
          <h3 className="text-lg font-black text-gray-900 mb-6 flex items-center gap-2">
            <Globe className="text-emerald-500" size={20} />
            {t('settings.appearance')}
          </h3>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-2">{t('sidebar.menu') /* Language / Dil */}</label>
              <div className="flex bg-gray-50 border border-gray-200 rounded-xl overflow-hidden p-1">
                <button 
                  onClick={() => setLanguage('tr')}
                  className={`flex-1 flex items-center justify-center gap-2 py-2 text-sm font-bold rounded-lg transition-colors ${language === 'tr' ? 'bg-white text-indigo-700 shadow-sm' : 'text-gray-500 hover:text-gray-900'}`}
                >
                  🇹🇷 TR
                </button>
                <button 
                  onClick={() => setLanguage('en')}
                  className={`flex-1 flex items-center justify-center gap-2 py-2 text-sm font-bold rounded-lg transition-colors ${language === 'en' ? 'bg-white text-indigo-700 shadow-sm' : 'text-gray-500 hover:text-gray-900'}`}
                >
                  🇬🇧 EN
                </button>
                <button 
                  onClick={() => setLanguage('es')}
                  className={`flex-1 flex items-center justify-center gap-2 py-2 text-sm font-bold rounded-lg transition-colors ${language === 'es' ? 'bg-white text-indigo-700 shadow-sm' : 'text-gray-500 hover:text-gray-900'}`}
                >
                  🇪🇸 ES
                </button>
              </div>
            </div>

            <div>
              <label className="block text-sm font-bold text-gray-700 mb-2">{t('settings.theme')}</label>
              <div className="flex gap-4">
                <button 
                  onClick={() => isDarkMode && onToggleDarkMode()}
                  className={`flex-1 font-bold py-2.5 rounded-xl flex items-center justify-center gap-2 transition ${!isDarkMode ? 'bg-indigo-50 border-2 border-indigo-500 text-indigo-700' : 'bg-gray-50 border border-gray-200 text-gray-500 hover:bg-gray-100'}`}
                >
                  <Settings2 size={16}/> {t('settings.themeLight')}
                </button>
                <button 
                  onClick={() => !isDarkMode && onToggleDarkMode()}
                  className={`flex-1 font-bold py-2.5 rounded-xl flex items-center justify-center gap-2 transition ${isDarkMode ? 'bg-indigo-50 border-2 border-indigo-500 text-indigo-700' : 'bg-gray-50 border border-gray-200 text-gray-500 hover:bg-gray-100'}`}
                >
                  <Moon size={16}/> {t('settings.themeDark')}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="pt-4 flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm font-bold text-gray-400">
          <Shield size={16} /> {t('settings.encryption')}
        </div>
        <div className="flex items-center gap-4">
          {saveStatus && <span className="text-sm font-bold text-emerald-600 animate-in fade-in">{saveStatus}</span>}
          <button 
            onClick={handleSave}
            className="flex items-center gap-2 bg-gray-900 text-white px-6 py-3 rounded-xl font-bold hover:bg-gray-800 transition shadow-lg shadow-gray-200"
          >
            <Save size={18} /> {t('settings.save')}
          </button>
        </div>
      </div>
    </div>
  );
}
