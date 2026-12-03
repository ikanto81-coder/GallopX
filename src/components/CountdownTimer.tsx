import { useState, useEffect } from 'react';
import { Clock } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

interface Props {
  targetDate: string;
}

export function CountdownTimer({ targetDate }: Props) {
  const { t, L } = useLanguage();
  const [timeLeft, setTimeLeft] = useState(() => calculateTimeLeft(targetDate));

  useEffect(() => {
    const timer = setInterval(() => {
      setTimeLeft(calculateTimeLeft(targetDate));
    }, 1000);

    return () => clearInterval(timer);
  }, [targetDate]);

  function calculateTimeLeft(target: string) {
    const difference = +new Date(target) - +new Date();
    let timeLeft = {
      hours: 0,
      minutes: 0,
      seconds: 0,
      isStarted: false
    };

    if (difference > 0) {
      timeLeft = {
        hours: Math.floor((difference / (1000 * 60 * 60))),
        minutes: Math.floor((difference / 1000 / 60) % 60),
        seconds: Math.floor((difference / 1000) % 60),
        isStarted: false
      };
    } else {
      timeLeft.isStarted = true;
    }

    return timeLeft;
  }

  if (timeLeft.isStarted) {
    return (
      <div className="flex items-center gap-2 bg-rose-100 text-rose-600 px-4 py-2 rounded-xl border border-rose-200 shadow-sm font-bold animate-pulse">
        <Clock size={18} />
        <span>{L('Yarış Başladı', 'Race Started')}</span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3 bg-indigo-900 text-white px-5 py-2.5 rounded-xl shadow-inner font-mono font-bold border border-indigo-700">
      <Clock size={18} className="text-indigo-400" />
      <div className="flex items-center gap-1.5 text-lg">
        <span className="bg-indigo-950 px-2.5 py-1 rounded-md min-w-[3rem] text-center shadow-[inset_0_2px_4px_rgba(0,0,0,0.3)]">{timeLeft.hours.toString().padStart(2, '0')}</span>
        <span className="text-indigo-300 pb-1">:</span>
        <span className="bg-indigo-950 px-2.5 py-1 rounded-md min-w-[3rem] text-center shadow-[inset_0_2px_4px_rgba(0,0,0,0.3)]">{timeLeft.minutes.toString().padStart(2, '0')}</span>
        <span className="text-indigo-300 pb-1">:</span>
        <span className="bg-indigo-950 px-2.5 py-1 rounded-md min-w-[3rem] text-center shadow-[inset_0_2px_4px_rgba(0,0,0,0.3)] text-amber-400">{timeLeft.seconds.toString().padStart(2, '0')}</span>
      </div>
    </div>
  );
}
