import { Megaphone, Crown } from 'lucide-react';
import { SubscriptionPlan } from '../types';
import { useLanguage } from '../context/LanguageContext';

interface Props {
  subscriptionPlan: SubscriptionPlan;
  /** Optional compact banner variant */
  variant?: 'banner' | 'inline';
  className?: string;
  onUpgrade?: () => void;
}

/** Tasteful free-tier ad placeholder — no AdSense account required. */
export function AdSlot({ subscriptionPlan, variant = 'banner', className = '', onUpgrade }: Props) {
  const { t } = useLanguage();
  if (subscriptionPlan !== 'free') return null;

  const isInline = variant === 'inline';

  return (
    <aside
      role="complementary"
      aria-label="Reklam alanı"
      className={`relative overflow-hidden rounded-2xl border border-dashed border-amber-300/80 bg-gradient-to-r from-amber-50 via-white to-indigo-50 ${
        isInline ? 'px-4 py-3' : 'px-5 py-4'
      } shadow-sm ${className}`}
    >
      <div className="flex items-center gap-3">
        <div className="shrink-0 w-10 h-10 rounded-xl bg-amber-100 border border-amber-200 flex items-center justify-center text-amber-700">
          <Megaphone size={18} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[10px] font-black uppercase tracking-widest text-amber-700 bg-amber-100 px-2 py-0.5 rounded-md">
              Reklam alanı
            </span>
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
              Sponsor slot
            </span>
          </div>
          <p className={`text-sm font-semibold text-gray-700 ${isInline ? 'mt-0.5' : 'mt-1'}`}>
            Ücretsiz planda gösterilir. Premium / Standart abonelikte gizlenir.
          </p>
          {onUpgrade && (
            <button
              type="button"
              onClick={onUpgrade}
              className="mt-2 inline-flex items-center gap-1.5 text-xs font-black text-indigo-700 hover:text-indigo-900 transition"
            >
              <Crown size={12} className="text-amber-500" />
              {t('premium.upsell.cta')}
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
