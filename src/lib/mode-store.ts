import { useEffect, useState } from 'react';
import type { AnalysisMode, MotorId } from './analysis-modes';
const K = 'gx-analysis-mode';
export interface ModePref { mode: AnalysisMode; motor: MotorId | '' }
export function getModePref(): ModePref {
  try { const j = JSON.parse(localStorage.getItem(K) || '{}'); return { mode: ['basit', 'dengeli', 'derin'].includes(j.mode) ? j.mode : 'dengeli', motor: ['harville', 'agf', 'form', 'karma'].includes(j.motor) ? j.motor : '' }; } catch { return { mode: 'dengeli', motor: '' }; }
}
export function setModePref(p: Partial<ModePref>) {
  const n = { ...getModePref(), ...p }; try { localStorage.setItem(K, JSON.stringify(n)); } catch { /* */ }
  window.dispatchEvent(new CustomEvent('gx-mode', { detail: n }));
}
export function useModePref(): [ModePref, (p: Partial<ModePref>) => void] {
  const [p, setP] = useState<ModePref>(getModePref);
  useEffect(() => { const h = () => setP(getModePref()); window.addEventListener('gx-mode', h); window.addEventListener('storage', h); return () => { window.removeEventListener('gx-mode', h); window.removeEventListener('storage', h); }; }, []);
  return [p, setModePref];
}
export const modeQuery = (p: ModePref) => `mode=${p.mode}${p.motor ? `&engine=${p.motor}` : ''}`;
