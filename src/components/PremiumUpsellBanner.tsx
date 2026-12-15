import { Crown, X, Sparkles } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { SubscriptionPlan } from '../types';
import { GROWTH_MODE } from '../lib/features';

interface Props {
  subscriptionPlan: SubscriptionPlan;
  visible: boolean;
  onDismiss: () => void;
  onOpenSubscription: () => void;
}

/** Soft, dismissible free→Premium CTA — does not block usage. */
export function PremiumUpsellBanner({
  subscriptionPlan,
  visible,
  onDismiss,
  onOpenSubscription,
}: Props) {
  const { t } = useLanguage();

  if (!visible || subscriptionPlan !== 'free') return null;

  return (
    <div className="mx-4 lg:mx-8 mt-3 mb-0 relative z-10">
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 px-4 py-3 rounded-2xl bg-gradient-to-r from-amber-50 via-white to-indigo-50 border border-amber-200/80 shadow-sm">
        <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
          <div className="shrink-0 w-10 h-10 rounded-xl bg-amber-100 border border-amber-200 flex items-center justify-center text-amber-700">
            <Crown size={18} />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-black text-gray-900 flex items-center gap-1.5">
              <Sparkles size={14} className="text-amber-500 shrink-0" />
              {GROWTH_MODE ? t('growth.upsell.title') : t('premium.upsell.title')}
            </p>
            <p className="text-xs font-medium text-gray-600 mt-0.5 leading-relaxed">
              {GROWTH_MODE ? t('growth.upsell.desc') : t('premium.upsell.desc')}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
          <button
            type="button"
            onClick={onOpenSubscription}
            className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-black shadow-sm transition"
          >
            {GROWTH_MODE ? t('growth.upsell.cta') : t('premium.upsell.cta')}
          </button>
          <button
            type="button"
            onClick={onDismiss}
            aria-label={t('premium.upsell.dismiss')}
            className="w-8 h-8 rounded-full flex items-center justify-center text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition"
          >
            <X size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
