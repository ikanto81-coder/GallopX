import { Info } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

type Variant = 'banner' | 'inline' | 'hero';

interface Props {
  variant?: Variant;
  className?: string;
}

/** Persistent legal separator: virtual simulation / analysis — not real betting. */
export function SimulationLegalNotice({ variant = 'banner', className = '' }: Props) {
  const { t } = useLanguage();
  const text = t('legal.simulationNotice');

  if (variant === 'hero') {
    return (
      <div
        role="note"
        className={`inline-flex items-start gap-2.5 px-4 py-2.5 rounded-xl bg-amber-500/15 border border-amber-400/30 text-amber-100/95 text-sm font-medium leading-snug max-w-2xl backdrop-blur-sm ${className}`}
      >
        <Info size={16} className="text-amber-400 shrink-0 mt-0.5" aria-hidden />
        <span>{text}</span>
      </div>
    );
  }

  if (variant === 'inline') {
    return (
      <div
        role="note"
        className={`flex items-start gap-2 px-3 py-2 rounded-xl bg-slate-800 border border-amber-500/25 text-amber-100/90 text-xs sm:text-sm font-medium leading-snug ${className}`}
      >
        <Info size={14} className="text-amber-400 shrink-0 mt-0.5" aria-hidden />
        <span>{text}</span>
      </div>
    );
  }

  return (
    <div
      role="note"
      className={`w-full shrink-0 bg-slate-900/95 border-b border-amber-500/20 px-3 sm:px-4 py-1.5 flex items-center justify-center gap-2 ${className}`}
    >
      <Info size={13} className="text-amber-400 shrink-0" aria-hidden />
      <p className="text-[11px] sm:text-xs font-medium text-slate-300 text-center leading-snug">
        {text}
      </p>
    </div>
  );
}
